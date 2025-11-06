from flask import Flask, render_template, request, jsonify, make_response, send_from_directory
import os, io
import json
from datetime import datetime
from PIL import Image
import numpy as np
import cv2
from pdf2image import convert_from_bytes
import pytesseract

app = Flask(__name__, static_folder='static', template_folder='templates')
UPLOAD_FOLDER = 'uploads'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 30 * 1024 * 1024  # 30 MB

ALLOWED_IMAGE_MIMES = ('image/jpeg', 'image/png')
ALLOWED_FILE_MIMES = ALLOWED_IMAGE_MIMES + ('application/pdf',)

# --- Helpers
def save_fileobj(fs, prefix):
    ext = os.path.splitext(fs.filename)[1] or ''
    ts = datetime.now().strftime("%Y%m%d%H%M%S")
    safe = fs.filename.replace(" ", "_").encode('utf-8', 'ignore').decode()
    filename = f"{prefix}_{ts}_{safe}"
    path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    fs.save(path)
    return filename, path

def read_image_from_filestorage(fs):
    data = fs.read()
    if fs.mimetype == 'application/pdf' or fs.filename.lower().endswith('.pdf'):
        images = convert_from_bytes(data, first_page=1, last_page=1, dpi=200)
        img = images[0].convert('RGB')
        arr = np.array(img)
    else:
        img = Image.open(io.BytesIO(data)).convert('RGB')
        arr = np.array(img)
    return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)

def variance_of_laplacian(cv_img):
    gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
    return cv2.Laplacian(gray, cv2.CV_64F).var()

def check_image_basic(cv_img):
    h, w = cv_img.shape[:2]
    errors = []
    if w < 800 or h < 480:
        errors.append('Resolução insuficiente (mínimo 800x480).')
    var = variance_of_laplacian(cv_img)
    if var < 130:
        errors.append('Imagem com baixa nitidez.')
    gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
    mean = float(gray.mean())
    if mean < 40:
        errors.append('Imagem muito escura.')
    if mean > 240:
        errors.append('Imagem muito clara ou estourada.')
    return errors, {'width': w, 'height': h, 'sharpness': var, 'brightness': mean}

def ocr_has_text(cv_img):
    rgb = cv2.cvtColor(cv_img, cv2.COLOR_BGR2RGB)
    pil = Image.fromarray(rgb)
    text = pytesseract.image_to_string(pil, lang='por')
    return len(text.strip()) >= 6, text.strip()

def validate_filestorage(fs, field):
    if not fs or fs.filename == '':
        return None, [f'Arquivo {field} ausente.']
    if fs.mimetype not in ALLOWED_FILE_MIMES:
        return None, [f'Formato não suportado para {field}.']
    try:
        cv_img = read_image_from_filestorage(fs)
    except Exception:
        return None, [f'Erro ao processar o arquivo {field}.']
    errs, meta = check_image_basic(cv_img)
    has_text, text = ocr_has_text(cv_img)
    if not has_text:
        errs.append('Pouco ou nenhum texto reconhecido.')
    else:
        doc_keywords = {
            'rgFrente': ['RG', 'Identidade', 'Registro', 'Nome', 'CPF'],
            'rgVerso': ['RG', 'Nascimento', 'Órgão', 'Identidade'],
            'cnhArquivo': ['CNH', 'Carteira', 'Motorista', 'Nome', 'CPF'],
            'comprovanteArquivo': ['Endereço', 'Rua', 'CEP', 'Conta', 'Fatura'],
            'cpfArquivo': ['CPF', 'Cadastro', 'Pessoa', 'Nome']
        }
        expected = doc_keywords.get(field, [])
        match_count = sum(1 for k in expected if k.lower() in text.lower())
        if match_count < 2:
            errs.append(f'O conteúdo de {field} não parece ser um documento válido.')
    try:
        fs.stream.seek(0)
    except Exception:
        pass
    return {'meta': meta, 'ocr_text': text}, errs

# --- Routes
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/uploads/<path:filename>')
def uploaded_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/validate_file', methods=['POST'])
def validate_file_route():
    field = request.form.get('field') or ''
    fs = request.files.get('file')
    result, errs = validate_filestorage(fs, field)
    if errs:
        return make_response(jsonify({"status":"error","errors":errs}), 400)
    return jsonify({"status":"ok","meta": result['meta'], "ocr_text": result['ocr_text']})

@app.route('/finalizar', methods=['POST'])
def finalizar():
    nome = (request.form.get('nome') or '').strip()
    cpf = (request.form.get('cpf') or '').strip()
    email = (request.form.get('email') or '').strip()
    documento_tipo = (request.form.get('documento_tipo') or '').strip()

    rua = (request.form.get('rua') or '').strip()
    numero = (request.form.get('numero') or '').strip()
    complemento = (request.form.get('complemento') or '').strip()
    bairro = (request.form.get('bairro') or '').strip()
    cidade = (request.form.get('cidade') or '').strip()
    estado = (request.form.get('estado') or '').strip()
    cep = (request.form.get('cep') or '').strip()

    errors = []
    if not nome: errors.append('Nome é obrigatório.')
    if not cpf: errors.append('CPF é obrigatório.')
    if not email: errors.append('E-mail é obrigatório.')
    if documento_tipo not in ('RG', 'CNH'): errors.append('Escolha RG ou CNH.')
    
    for field_name, val in (('Rua', rua),('Número', numero),('Bairro', bairro),
                          ('Cidade', cidade),('Estado', estado),('CEP', cep)):
        if not val:
            errors.append(f'{field_name} é obrigatório.')

    if errors:
        return make_response(jsonify({"status":"error","errors":errors}), 400)

    # Validar e salvar arquivos
    save_map = {}
    file_checks = []

    if documento_tipo == 'RG':
        for field, prefix in [('rgFrente', 'rg_frente'), ('rgVerso', 'rg_verso')]:
            result, errs = validate_filestorage(request.files.get(field), field)
            if result:
                filename, _ = save_fileobj(request.files.get(field), prefix)
                save_map[prefix] = filename
            file_checks.append((field, errs))
    else:
        result, errs = validate_filestorage(request.files.get('cnhArquivo'), 'cnhArquivo')
        if result:
            filename, _ = save_fileobj(request.files.get('cnhArquivo'), 'cnh')
            save_map['cnh'] = filename
        file_checks.append(('cnhArquivo', errs))

    # Comprovante é obrigatório
    result, errs = validate_filestorage(request.files.get('comprovanteArquivo'), 'comprovanteArquivo')
    if result:
        filename, _ = save_fileobj(request.files.get('comprovanteArquivo'), 'comprovante')
        save_map['comprovante'] = filename
    file_checks.append(('comprovanteArquivo', errs))

    # CPF é opcional
    if 'cpfArquivo' in request.files:
        result, errs = validate_filestorage(request.files.get('cpfArquivo'), 'cpfArquivo')
        if result:
            filename, _ = save_fileobj(request.files.get('cpfArquivo'), 'cpf')
            save_map['cpf'] = filename
        if errs:
            file_checks.append(('cpfArquivo', errs))

    # Verificar erros nos arquivos
    file_errors = []
    for fname, errs in file_checks:
        if errs:
            file_errors.extend(f"{fname}: {err}" for err in errs)
    
    if file_errors:
        # Limpar arquivos em caso de erro
        for filename in save_map.values():
            try:
                os.remove(os.path.join(app.config['UPLOAD_FOLDER'], filename))
            except:
                pass
        return make_response(jsonify({"status":"error","errors":file_errors}), 400)

    # Criar cadastro final
    cadastro = {
        "nome": nome,
        "cpf": cpf,
        "email": email,
        "documento_tipo": documento_tipo,
        "endereco": {
            "rua": rua,
            "numero": numero,
            "complemento": complemento,
            "bairro": bairro,
            "cidade": cidade,
            "estado": estado,
            "cep": cep
        },
        "arquivos": save_map
    }

    # Salvar cadastro
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    cadastro_filename = f"cadastro_{timestamp}_{cpf}.json"
    cadastro_path = os.path.join(app.config['UPLOAD_FOLDER'], cadastro_filename)
    
    with open(cadastro_path, 'w', encoding='utf-8') as f:
        json.dump(cadastro, f, ensure_ascii=False, indent=4)

    return jsonify({
        "status": "ok",
        "mensagem": "✅ Cadastro recebido com sucesso!",
        "cadastro_id": cadastro_filename
    })

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)