<script src="{{ url_for('static', filename='js/validation.js') }}"></script>

document.addEventListener('DOMContentLoaded', () => {

  async function validateFile(file, fieldName) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('field', fieldName);

    try {
      const response = await fetch('/validate_file', { method: 'POST', body: formData });
      const data = await response.json().catch(()=>({}));
      return { isValid: response.ok, errors: data.errors || [] };
    } catch (err) {
      console.error('Erro na validação:', err);
      return { isValid: false, errors: ['Erro ao validar documento'] };
    }
  }

  async function validateAllDocuments() {
    const errors = [];
    const tipoEl = document.querySelector('input[name="documento_tipo"]:checked');
    const documentoTipo = tipoEl ? tipoEl.value : '';

    // comprovante
    const comprovante = document.querySelector('input[name="comprovanteArquivo"]');
    if (!comprovante || !comprovante.files.length) {
      errors.push('Comprovante de residência é obrigatório');
    } else {
      const r = await validateFile(comprovante.files[0], 'comprovanteArquivo');
      if (!r.isValid) errors.push(...r.errors.map(e => `Comprovante: ${e}`));
    }

    if (documentoTipo === 'RG') {
      const rgF = document.querySelector('input[name="rgFrente"]');
      const rgV = document.querySelector('input[name="rgVerso"]');
      if (!rgF || !rgF.files.length) errors.push('RG frente é obrigatório');
      else {
        const r = await validateFile(rgF.files[0], 'rgFrente');
        if (!r.isValid) errors.push(...r.errors.map(e => `RG Frente: ${e}`));
      }
      if (!rgV || !rgV.files.length) errors.push('RG verso é obrigatório');
      else {
        const r = await validateFile(rgV.files[0], 'rgVerso');
        if (!r.isValid) errors.push(...r.errors.map(e => `RG Verso: ${e}`));
      }
    } else {
      const cnh = document.querySelector('input[name="cnhArquivo"]');
      if (!cnh || !cnh.files.length) errors.push('CNH é obrigatória');
      else {
        const r = await validateFile(cnh.files[0], 'cnhArquivo');
        if (!r.isValid) errors.push(...r.errors.map(e => `CNH: ${e}`));
      }
    }

    // cpf opcional
    const cpfFile = document.querySelector('input[name="cpfArquivo"]');
    if (cpfFile && cpfFile.files.length) {
      const r = await validateFile(cpfFile.files[0], 'cpfArquivo');
      if (!r.isValid) errors.push(...r.errors.map(e => `CPF: ${e}`));
    }

    return errors;
  }

  // validação imediata ao escolher arquivo (feedback rápido)
  document.querySelectorAll('input[type="file"]').forEach(input => {
    input.addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const res = await validateFile(f, e.target.name);
      if (!res.isValid) {
        alert(`${e.target.name}: ${res.errors.join('\n')}`);
        e.target.value = ''; // opcional: limpar input
      } else {
        console.log(`${e.target.name} OK`);
      }
    });
  });

  // validação ao clicar para ir para a etapa 3
  const btn = document.querySelector('button[data-next-step="3"]');
  if (btn) {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const loadingEl = document.getElementById('loading') || document.body;
      loadingEl.classList.add('loading');
      try {
        const errors = await validateAllDocuments();
        if (errors.length) {
          alert('Por favor corrija:\n\n' + errors.join('\n'));
          return;
        }
        // avance para etapa 3 usando sua função existente
        if (typeof nextStep === 'function') nextStep(3);
        else console.warn('nextStep não encontrada — implemente a navegação para etapa 3.');
      } finally {
        loadingEl.classList.remove('loading');
      }
    });
  } else {
    console.warn('Botão para etapa 3 não encontrado (selector: button[data-next-step="3"])');
  }

});