// elementos
const etapa1 = document.getElementById('etapa1');
const etapa2 = document.getElementById('etapa2');
const etapa3 = document.getElementById('etapa3');
const barFill = document.getElementById('bar-fill');
const stepLabel = document.getElementById('step-label');

function setStep(n){
  stepLabel.textContent = `Passo ${n} de 3`;
  if(n===1) barFill.style.width='33%';
  if(n===2) barFill.style.width='66%';
  if(n===3) barFill.style.width='100%';
}

// utilitários
function show(el){ el.style.display='block'; }
function hide(el){ el.style.display='none'; }

function validateBasicStep1(){
  const required = ['nome','cpf','email','rua','numero','bairro','cidade','estado','cep'];
  for(const id of required){
    const v = document.getElementById(id).value.trim();
    if(!v) return {ok:false, missing:id};
  }
  return {ok:true};
}

// file helpers (client-side)
function validateFileClient(file){
  const maxSize = 12 * 1024 * 1024;
  const allowed = ['image/jpeg','image/png','application/pdf'];
  if(!file) return {ok:false,msg:'Arquivo ausente'};
  if(!allowed.includes(file.type)) return {ok:false,msg:'Formato não suportado'};
  if(file.size > maxSize) return {ok:false,msg:'Arquivo muito grande (máx 12MB)'};
  return {ok:true};
}

// basic sharpness estimator (variance of grayscale samples)
function estimateSharpness(img, cb){
  const c = document.createElement('canvas');
  const step = 8;
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d');
  ctx.drawImage(img,0,0);
  try{
    const data = ctx.getImageData(0,0,c.width,c.height).data;
    let vals=[], mean=0;
    for(let y=0;y<c.height;y+=step){
      for(let x=0;x<c.width;x+=step){
        const i = (y*c.width + x)*4;
        const gray = 0.299*data[i] + 0.587*data[i+1] + 0.114*data[i+2];
        vals.push(gray);
        mean += gray;
      }
    }
    mean /= vals.length;
    let variance = 0;
    vals.forEach(v=> variance += (v-mean)*(v-mean));
    variance /= vals.length;
    cb(null, variance);
  }catch(err){
    cb(err, 0);
  }
}

function handlePreviewAndChecks(inputId, previewId){
  const input = document.getElementById(inputId);
  const preview = document.getElementById(previewId);
  if(!input) return;
  input.addEventListener('change', (e)=>{
    const file = e.target.files[0];
    if(!file){ hide(preview); return; }
    const v = validateFileClient(file);
    if(!v.ok){ alert(v.msg); e.target.value=''; hide(preview); return; }
    const url = URL.createObjectURL(file);
    if(file.type === 'application/pdf'){
      preview.style.display='none';
      return;
    }
    const img = new Image();
    img.src = url;
    img.onload = () => {
      if(img.naturalWidth < 800 || img.naturalHeight < 480){
        alert('Imagem pequena. Use foto/scan com resolução maior.');
        e.target.value=''; URL.revokeObjectURL(url); hide(preview); return;
      }
      estimateSharpness(img, (err, variance) => {
        if(err || variance < 60){
          alert('Imagem parece borrada. Refaça uma foto mais nítida.');
          e.target.value=''; URL.revokeObjectURL(url); hide(preview); return;
        }
        preview.src = url;
        preview.style.display = 'block';
      });
    };
    img.onerror = () => { alert('Erro ao carregar imagem.'); e.target.value=''; hide(preview); };
  });
}

// initialize previews/checks
document.addEventListener('DOMContentLoaded', () => {
  handlePreviewAndChecks('rgFrente','preview-rg-frente');
  handlePreviewAndChecks('rgVerso','preview-rg-verso');
  handlePreviewAndChecks('cnhArquivo','preview-cnh');
  handlePreviewAndChecks('cpfArquivo','preview-cpf');
  handlePreviewAndChecks('comprovanteArquivo','preview-comprovante');

  // toggle doc blocks
  const radios = document.querySelectorAll('input[name="documento_tipo"]');
  const rgBlock = document.getElementById('rg-block');
  const cnhBlock = document.getElementById('cnh-block');
  function updateDocBlocks(){
    const sel = document.querySelector('input[name="documento_tipo"]:checked');
    if(!sel){ hide(rgBlock); hide(cnhBlock); return; }
    if(sel.value==='RG'){ show(rgBlock); hide(cnhBlock); }
    else { hide(rgBlock); show(cnhBlock); }
  }
  radios.forEach(r=> r.addEventListener('change', updateDocBlocks));
  updateDocBlocks();
});

// navigation buttons
document.getElementById('btnNext1').addEventListener('click', ()=>{
  const v = validateBasicStep1();
  if(!v.ok){ alert('Preencha todos os campos obrigatórios.'); return; }
  etapa1.style.display='none';
  etapa2.style.display='block';
  setStep(2);
});

document.getElementById('btnBack2').addEventListener('click', ()=>{
  etapa2.style.display='none'; etapa1.style.display='block'; setStep(1);
});

document.getElementById('btnNext2').addEventListener('click', ()=>{
  const docTypeEl = document.querySelector('input[name="documento_tipo"]:checked');
  if(!docTypeEl){ alert('Escolha o tipo de documento: RG ou CNH.'); return; }
  const dt = docTypeEl.value;
  if(dt==='RG'){
    if(!document.getElementById('rgFrente').files.length || !document.getElementById('rgVerso').files.length){
      alert('Envie frente e verso do RG.'); return;
    }
  } else {
    if(!document.getElementById('cnhArquivo').files.length){
      alert('Envie a CNH.'); return;
    }
  }
  if(!document.getElementById('comprovanteArquivo').files.length){
    alert('Envie comprovante de residência.'); return;
  }

  document.getElementById('res-nome').textContent = document.getElementById('nome').value.trim();
  document.getElementById('res-cpf').textContent = document.getElementById('cpf').value.trim();
  document.getElementById('res-email').textContent = document.getElementById('email').value.trim();
  const rua = document.getElementById('rua').value.trim();
  const numero = document.getElementById('numero').value.trim();
  const complemento = document.getElementById('complemento').value.trim();
  const bairro = document.getElementById('bairro').value.trim();
  const cidade = document.getElementById('cidade').value.trim();
  const estado = document.getElementById('estado').value.trim();
  const cep = document.getElementById('cep').value.trim();
  document.getElementById('res-endereco').textContent = `${rua}, ${numero}${complemento ? ' • '+complemento : ''} — ${bairro} — ${cidade}/${estado} — CEP ${cep}`;

  const docsList = document.getElementById('res-docs');
  docsList.innerHTML = '';
  if(dt==='RG'){ docsList.innerHTML += '<li>RG - Frente</li><li>RG - Verso</li>'; }
  else { docsList.innerHTML += '<li>CNH</li>'; }
  if(document.getElementById('cpfArquivo').files.length) docsList.innerHTML += '<li>CPF (arquivo)</li>';
  docsList.innerHTML += '<li>Comprovante de Residência</li>';

  etapa2.style.display='none'; etapa3.style.display='block'; setStep(3);
});

document.getElementById('btnBack3').addEventListener('click', ()=>{
  etapa3.style.display='none'; etapa2.style.display='block'; setStep(2);
});

document.getElementById('btnFinish').addEventListener('click', ()=>{
  const form = new FormData();
  ['nome','cpf','email','rua','numero','complemento','bairro','cidade','estado','cep'].forEach(id=>{
    form.append(id, document.getElementById(id).value.trim());
  });
  const docTypeEl = document.querySelector('input[name="documento_tipo"]:checked');
  if(docTypeEl) form.append('documento_tipo', docTypeEl.value);

  // attach files if present
  const attachIfPresent = (inputId, key) => {
    const el = document.getElementById(inputId);
    if(el && el.files && el.files.length) form.append(key, el.files[0]);
  };
  attachIfPresent('rgFrente', 'rgFrente');
  attachIfPresent('rgVerso', 'rgVerso');
  attachIfPresent('cnhArquivo', 'cnhArquivo');
  attachIfPresent('cpfArquivo', 'cpfArquivo');
  attachIfPresent('comprovanteArquivo', 'comprovanteArquivo');

  const btn = document.getElementById('btnFinish');
  btn.disabled = true;

  fetch('/finalizar', { method: 'POST', body: form })
    .then(response => {
      if (!response.ok) return response.json().then(data => Promise.reject(data));
      return response.json();
    })
    .then(data => {
      alert(data.mensagem || 'Cadastro enviado com sucesso.');
      window.location.reload();
    })
    .catch(err => {
      const msg = err && err.errors ? err.errors.join('\n') : 'Erro ao enviar o formulário.';
      alert(msg);
      btn.disabled = false;
    });
});
