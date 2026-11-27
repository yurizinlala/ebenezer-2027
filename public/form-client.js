(function () {
  const DRAFT_KEY = 'ebenezer_2027_draft_v1';
  const FONT_KEY = 'ebenezer_2027_font_scale';
  const sections = window.EBENEZER_SECTIONS || [];

  const state = {
    stepIndex: -1, // -1 = welcome, 0..6 = sections, 7 = success
    formData: loadDraft(),
    submitting: false
  };

  // DOM Elements
  const welcomeScreen = document.getElementById('welcomeScreen');
  const formScreen = document.getElementById('formScreen');
  const successScreen = document.getElementById('successScreen');
  const progressWrap = document.getElementById('progressWrap');
  const progressLabel = document.getElementById('progressLabel');
  const progressFill = document.getElementById('progressFill');
  const progressBar = document.getElementById('progressBar');
  const draftStatus = document.getElementById('draftStatus');
  const stepContent = document.getElementById('stepContent');
  const errorBanner = document.getElementById('errorBanner');
  const resumeNotice = document.getElementById('resumeNotice');
  const startBtn = document.getElementById('startBtn');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const newWorkerBtn = document.getElementById('newWorkerBtn');
  const successGreeting = document.getElementById('successGreeting');
  const fontSizeBtn = document.getElementById('fontSizeBtn');
  const fontSizeLabel = document.getElementById('fontSizeLabel');

  function emptyFormData() {
    return {
      fullName: '',
      age: '',
      churchTenure: '',
      currentRole: '',
      roleTenure: '',
      answers: {}
    };
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return emptyFormData();
      const parsed = JSON.parse(raw);
      return {
        fullName: parsed.fullName || '',
        age: parsed.age || '',
        churchTenure: parsed.churchTenure || '',
        currentRole: parsed.currentRole || '',
        roleTenure: parsed.roleTenure || '',
        answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {}
      };
    } catch {
      return emptyFormData();
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state.formData));
      draftStatus.textContent = 'Salvo neste aparelho ✓';
    } catch {
      // Ignore storage quota issues
    }
  }

  function hasDraftContent() {
    const d = state.formData;
    return Boolean(
      d.fullName ||
      d.age ||
      d.churchTenure ||
      d.currentRole ||
      d.roleTenure ||
      Object.keys(d.answers).length > 0
    );
  }

  // Font size accessibility toggle (Normal -> Grande -> Muito Grande)
  const fontModes = ['', 'font-large', 'font-xlarge'];
  const fontLabels = ['Aumentar letra', 'Letra grande', 'Letra normal'];
  let fontIdx = Number(localStorage.getItem(FONT_KEY) || 0) % 3;

  function applyFontMode() {
    document.documentElement.classList.remove('font-large', 'font-xlarge');
    if (fontModes[fontIdx]) {
      document.documentElement.classList.add(fontModes[fontIdx]);
    }
    fontSizeLabel.textContent = fontLabels[fontIdx];
  }

  applyFontMode();
  fontSizeBtn.addEventListener('click', () => {
    fontIdx = (fontIdx + 1) % 3;
    localStorage.setItem(FONT_KEY, String(fontIdx));
    applyFontMode();
  });

  if (hasDraftContent()) {
    resumeNotice.classList.remove('hidden');
    startBtn.textContent = 'Continuar Formulário →';
  }

  function getValue(field) {
    if (field.topLevel) {
      return state.formData[field.key] || '';
    }
    return state.formData.answers[field.key];
  }

  function setValue(field, value) {
    if (field.topLevel) {
      state.formData[field.key] = value;
    } else {
      state.formData.answers[field.key] = value;
    }
    saveDraft();
  }

  function setAnswerKey(key, value) {
    state.formData.answers[key] = value;
    saveDraft();
  }

  function showError(message) {
    if (!message) {
      errorBanner.classList.add('hidden');
      errorBanner.textContent = '';
      return;
    }
    errorBanner.textContent = message;
    errorBanner.classList.remove('hidden');
    errorBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderField(field) {
    const block = document.createElement('div');
    block.className = 'question-block';

    const label = document.createElement('label');
    label.className = 'question-label';
    label.setAttribute('for', `field_${field.key}`);
    label.textContent = field.label;

    if (field.required) {
      const req = document.createElement('span');
      req.className = 'required-pill';
      req.textContent = 'Obrigatório';
      label.appendChild(req);
    }
    block.appendChild(label);

    if (field.privacyNotice) {
      const priv = document.createElement('div');
      priv.className = 'privacy-box';
      priv.textContent = '🔒 ' + field.privacyNotice;
      block.appendChild(priv);
    }

    if (field.hint) {
      const hint = document.createElement('p');
      hint.className = 'question-hint';
      hint.textContent = field.hint;
      block.appendChild(hint);
    }

    if (field.type === 'text') {
      const input = document.createElement('input');
      input.type = 'text';
      input.id = `field_${field.key}`;
      input.className = 'input-text';
      if (field.inputMode) input.inputMode = field.inputMode;
      input.placeholder = field.placeholder || '';
      input.value = getValue(field) || '';
      input.addEventListener('input', (e) => {
        input.classList.remove('input-error');
        showError('');
        setValue(field, e.target.value);
      });
      block.appendChild(input);
      return block;
    }

    if (field.type === 'textarea') {
      const textarea = document.createElement('textarea');
      textarea.id = `field_${field.key}`;
      textarea.className = 'input-textarea';
      textarea.placeholder = field.placeholder || '';
      textarea.value = getValue(field) || '';
      textarea.addEventListener('input', (e) => {
        setValue(field, e.target.value);
      });
      block.appendChild(textarea);
      return block;
    }

    if (field.type === 'radio' || field.type === 'checkbox') {
      const isCheckbox = field.type === 'checkbox';
      const modeHint = document.createElement('span');
      modeHint.className = 'mode-hint';
      modeHint.textContent = isCheckbox
        ? 'Pode marcar quantas opções quiser'
        : 'Toque em uma opção abaixo';
      block.appendChild(modeHint);

      const grid = document.createElement('div');
      grid.className = 'options-grid';

      const currentVal = getValue(field);
      const selectedSet = isCheckbox
        ? new Set(Array.isArray(currentVal) ? currentVal : [])
        : new Set(currentVal ? [currentVal] : []);

      let otherInputWrap = null;

      field.options.forEach((optText, idx) => {
        const optionLabel = document.createElement('label');
        optionLabel.className = 'option-card' + (selectedSet.has(optText) ? ' selected' : '');

        const input = document.createElement('input');
        input.type = isCheckbox ? 'checkbox' : 'radio';
        input.name = `group_${field.key}`;
        input.id = `field_${field.key}_${idx}`;
        input.value = optText;
        input.checked = selectedSet.has(optText);

        const indicator = document.createElement('span');
        indicator.className = `option-indicator ${isCheckbox ? 'checkbox' : 'radio'}`;
        indicator.textContent = input.checked ? '✓' : '';

        const textSpan = document.createElement('span');
        textSpan.textContent = optText;

        optionLabel.appendChild(input);
        optionLabel.appendChild(indicator);
        optionLabel.appendChild(textSpan);

        input.addEventListener('change', () => {
          if (isCheckbox) {
            if (input.checked) {
              selectedSet.add(optText);
            } else {
              selectedSet.delete(optText);
            }
            setValue(field, Array.from(selectedSet));
            optionLabel.classList.toggle('selected', input.checked);
            indicator.textContent = input.checked ? '✓' : '';
          } else {
            selectedSet.clear();
            selectedSet.add(optText);
            setValue(field, optText);
            const allCards = grid.querySelectorAll('.option-card');
            allCards.forEach((card) => {
              const cardInput = card.querySelector('input');
              const cardInd = card.querySelector('.option-indicator');
              const active = cardInput.checked;
              card.classList.toggle('selected', active);
              cardInd.textContent = active ? '✓' : '';
            });
          }

          if (otherInputWrap && field.otherTrigger) {
            const showOther = selectedSet.has(field.otherTrigger);
            otherInputWrap.classList.toggle('hidden', !showOther);
          }
        });

        grid.appendChild(optionLabel);
      });

      block.appendChild(grid);

      if (field.otherKey && field.otherTrigger) {
        otherInputWrap = document.createElement('div');
        otherInputWrap.className =
          'conditional-box' + (selectedSet.has(field.otherTrigger) ? '' : ' hidden');

        const otherInput = document.createElement('input');
        otherInput.type = 'text';
        otherInput.className = 'input-text';
        otherInput.placeholder = field.otherPlaceholder || 'Especifique...';
        otherInput.value = state.formData.answers[field.otherKey] || '';
        otherInput.addEventListener('input', (e) => {
          setAnswerKey(field.otherKey, e.target.value);
        });
        otherInputWrap.appendChild(otherInput);
        block.appendChild(otherInputWrap);
      }

      if (field.extraTextKey) {
        const extraWrap = document.createElement('div');
        extraWrap.className = 'conditional-box';
        const extraLabel = document.createElement('label');
        extraLabel.className = 'question-hint';
        extraLabel.style.display = 'block';
        extraLabel.style.fontWeight = '700';
        extraLabel.style.marginBottom = '0.4rem';
        extraLabel.textContent = field.extraTextLabel || 'Detalhes adicionais:';

        const extraTextarea = document.createElement('textarea');
        extraTextarea.className = 'input-textarea';
        extraTextarea.style.minHeight = '90px';
        extraTextarea.placeholder = field.extraTextPlaceholder || '';
        extraTextarea.value = state.formData.answers[field.extraTextKey] || '';
        extraTextarea.addEventListener('input', (e) => {
          setAnswerKey(field.extraTextKey, e.target.value);
        });

        extraWrap.appendChild(extraLabel);
        extraWrap.appendChild(extraTextarea);
        block.appendChild(extraWrap);
      }
    }

    return block;
  }

  function renderStep() {
    showError('');

    welcomeScreen.classList.toggle('hidden', state.stepIndex !== -1);
    formScreen.classList.toggle(
      'hidden',
      state.stepIndex < 0 || state.stepIndex >= sections.length
    );
    successScreen.classList.toggle('hidden', state.stepIndex !== sections.length);
    progressWrap.classList.toggle(
      'hidden',
      state.stepIndex < 0 || state.stepIndex >= sections.length
    );

    if (state.stepIndex < 0 || state.stepIndex >= sections.length) {
      return;
    }

    const sec = sections[state.stepIndex];
    const total = sections.length;
    const pct = Math.round(((state.stepIndex + 1) / total) * 100);

    progressLabel.textContent = `Etapa ${sec.number} de ${total} • ${sec.title}`;
    progressFill.style.width = `${pct}%`;
    progressBar.setAttribute('aria-valuenow', String(sec.number));

    stepContent.innerHTML = '';

    const badge = document.createElement('span');
    badge.className = 'section-badge';
    badge.textContent = `Seção ${sec.number} de ${total}`;
    stepContent.appendChild(badge);

    const title = document.createElement('h2');
    title.className = 'section-title serif';
    title.textContent = sec.title;
    stepContent.appendChild(title);

    const sub = document.createElement('p');
    sub.className = 'section-subtitle';
    sub.textContent = sec.subtitle;
    stepContent.appendChild(sub);

    const skipNote = document.createElement('div');
    skipNote.className = 'skip-note';
    skipNote.textContent =
      sec.number === 1
        ? 'Apenas o seu nome completo é obrigatório. As demais perguntas podem ser respondidas com calma ou puladas se preferir.'
        : 'Não precisa ter pressa. Se não souber ou preferir não responder alguma pergunta, pode pular e ir para a próxima.';
    stepContent.appendChild(skipNote);

    sec.fields.forEach((field) => {
      stepContent.appendChild(renderField(field));
    });

    prevBtn.textContent = state.stepIndex === 0 ? '← Início' : '← Voltar';

    const isLast = state.stepIndex === total - 1;
    nextBtn.className = isLast ? 'btn btn-success' : 'btn btn-primary';
    nextBtn.textContent = isLast ? 'Enviar Respostas ✓' : 'Avançar →';

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function validateCurrentStep() {
    if (state.stepIndex === 0) {
      const name = String(state.formData.fullName || '').trim();
      if (name.length < 2) {
        const nameInput = document.getElementById('field_fullName');
        if (nameInput) {
          nameInput.classList.add('input-error');
          nameInput.focus();
        }
        showError('Por favor, escreva seu nome completo para que o pastor identifique sua ficha.');
        return false;
      }
    }
    return true;
  }

  async function submitForm() {
    if (state.submitting) return;
    state.submitting = true;
    nextBtn.disabled = true;
    nextBtn.textContent = 'Enviando...';
    showError('');

    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.formData)
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        showError(data.error || 'Não foi possível enviar agora. Tente novamente.');
        return;
      }

      const firstName = String(state.formData.fullName || '').trim().split(/\s+/)[0];
      successGreeting.textContent = firstName
        ? `Obrigado, ${firstName}! Suas respostas foram guardadas com segurança para a reunião pastoral de 2027.`
        : 'Obrigado! Suas respostas foram guardadas com segurança para a reunião pastoral de 2027.';

      localStorage.removeItem(DRAFT_KEY);
      state.formData = emptyFormData();
      state.stepIndex = sections.length;
      renderStep();
    } catch {
      showError('Sem conexão com o servidor no momento. Suas respostas continuam salvas neste aparelho — tente enviar novamente.');
    } finally {
      state.submitting = false;
      nextBtn.disabled = false;
      if (state.stepIndex === sections.length - 1) {
        nextBtn.textContent = 'Enviar Respostas ✓';
      }
    }
  }

  startBtn.addEventListener('click', () => {
    state.stepIndex = 0;
    renderStep();
  });

  prevBtn.addEventListener('click', () => {
    if (state.stepIndex <= 0) {
      state.stepIndex = -1;
    } else {
      state.stepIndex -= 1;
    }
    renderStep();
  });

  nextBtn.addEventListener('click', () => {
    if (!validateCurrentStep()) return;
    if (state.stepIndex === sections.length - 1) {
      submitForm();
    } else {
      state.stepIndex += 1;
      renderStep();
    }
  });

  newWorkerBtn.addEventListener('click', () => {
    localStorage.removeItem(DRAFT_KEY);
    state.formData = emptyFormData();
    state.stepIndex = 0;
    resumeNotice.classList.add('hidden');
    startBtn.textContent = 'Começar Formulário →';
    renderStep();
  });

  renderStep();
})();
