(function () {
  const sections = window.EBENEZER_SECTIONS || [];

  const loginView = document.getElementById('loginView');
  const dashboardView = document.getElementById('dashboardView');
  const loginForm = document.getElementById('loginForm');
  const pinInput = document.getElementById('pinInput');
  const loginError = document.getElementById('loginError');
  const logoutBtn = document.getElementById('logoutBtn');
  const printBtn = document.getElementById('printBtn');
  const refreshBtn = document.getElementById('refreshBtn');

  const statsGrid = document.getElementById('statsGrid');
  const ministryBars = document.getElementById('ministryBars');
  const searchInput = document.getElementById('searchInput');
  const areaFilter = document.getElementById('areaFilter');
  const careFilter = document.getElementById('careFilter');
  const resultCount = document.getElementById('resultCount');
  const tableBody = document.getElementById('tableBody');

  const detailModal = document.getElementById('detailModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const modalTitle = document.getElementById('modalTitle');
  const modalSub = document.getElementById('modalSub');
  const modalDate = document.getElementById('modalDate');
  const modalBody = document.getElementById('modalBody');
  const modalStatusSelect = document.getElementById('modalStatusSelect');
  const modalNotesInput = document.getElementById('modalNotesInput');
  const saveReviewBtn = document.getElementById('saveReviewBtn');
  const saveReviewFeedback = document.getElementById('saveReviewFeedback');
  const deleteRecordBtn = document.getElementById('deleteRecordBtn');

  let allSubmissions = [];
  let activeSubmissionId = null;

  const STATUS_LABELS = {
    novo: 'Novo',
    conversa_pendente: 'Conversa pendente',
    conversa_realizada: 'Conversa realizada',
    definido_2027: 'Definido 2027'
  };

  function needsCareConversation(sub) {
    const a = sub.answers || {};
    const wantsChange =
      a.q11_permanecer_ou_mudar === 'Gostaria de mudar de departamento.' ||
      a.q9_avaliacao_funcao_atual === 'Gostaria de experimentar outra área.' ||
      a.q9_avaliacao_funcao_atual === 'Tenho encontrado dificuldades.' ||
      a.q9_avaliacao_funcao_atual === 'Preciso de mais capacitação.';
    const hasDifficultyText = Boolean(
      a.q10_dificuldades_ministerio &&
      a.q10_dificuldades_ministerio.trim() &&
      !/^(não|nao|nenhuma|nenhum|-)$/i.test(a.q10_dificuldades_ministerio.trim())
    );
    const hasPersonalNote = Boolean(a.q19_questao_pessoal_2027 && a.q19_questao_pessoal_2027.trim());
    return wantsChange || hasDifficultyText || hasPersonalNote;
  }

  function formatDate(isoLike) {
    if (!isoLike) return '';
    const d = new Date(isoLike.includes('T') ? isoLike : isoLike.replace(' ', 'T') + 'Z');
    if (Number.isNaN(d.getTime())) return isoLike;
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatChamadoArea(answers) {
    if (!answers) return 'Não informado';
    if (answers.q1_chamado_area === 'Outra.' && answers.q1_chamado_outra) {
      return `Outra: ${answers.q1_chamado_outra}`;
    }
    return answers.q1_chamado_area || 'Não informado';
  }

  async function checkSession() {
    const res = await fetch('/api/pastor/session');
    const data = await res.json();
    if (data.authenticated) {
      showDashboard();
    } else {
      showLogin();
    }
  }

  function showLogin() {
    loginView.classList.remove('hidden');
    dashboardView.classList.add('hidden');
    logoutBtn.classList.add('hidden');
    pinInput.focus();
  }

  async function showDashboard() {
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
    await loadSubmissions();
  }

  async function loadSubmissions() {
    const res = await fetch('/api/pastor/submissions');
    if (res.status === 401) {
      showLogin();
      return;
    }
    const data = await res.json();
    allSubmissions = data.submissions || [];
    populateAreaFilter();
    renderStats();
    renderMinistryDistribution();
    renderTable();
  }

  function populateAreaFilter() {
    const current = areaFilter.value;
    const areas = new Set();
    allSubmissions.forEach((s) => {
      const area = s.answers && s.answers.q1_chamado_area;
      if (area) areas.add(area);
    });
    areaFilter.innerHTML = '<option value="">Todas as áreas de chamado</option>';
    Array.from(areas)
      .sort()
      .forEach((area) => {
        const opt = document.createElement('option');
        opt.value = area;
        opt.textContent = area;
        areaFilter.appendChild(opt);
      });
    areaFilter.value = current;
  }

  function renderStats() {
    const total = allSubmissions.length;
    const careCount = allSubmissions.filter(needsCareConversation).length;
    const trainingYes = allSubmissions.filter(
      (s) => s.answers && (s.answers.q13_interesse_treinamento === 'Sim.' || s.answers.q13_interesse_treinamento === 'Talvez.')
    ).length;
    const stayCount = allSubmissions.filter(
      (s) => s.answers && s.answers.q11_permanecer_ou_mudar === 'Desejo permanecer.'
    ).length;

    const cards = [
      {
        label: 'Total de Obreiros',
        value: total,
        sub: 'Fichas recebidas para 2027'
      },
      {
        label: 'Sugerir Conversa Individual',
        value: careCount,
        sub: 'Mudança, dificuldades ou questão pessoal'
      },
      {
        label: 'Desejam Permanecer',
        value: stayCount,
        sub: 'Na função ministerial atual'
      },
      {
        label: 'Interesse em Capacitação',
        value: trainingYes,
        sub: 'Responderam Sim ou Talvez'
      }
    ];

    statsGrid.innerHTML = cards
      .map(
        (c) => `
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(c.label)}</div>
        <div class="stat-value">${c.value}</div>
        <div class="stat-sub">${escapeHtml(c.sub)}</div>
      </div>`
      )
      .join('');
  }

  function renderMinistryDistribution() {
    if (allSubmissions.length === 0) {
      ministryBars.innerHTML = '<p style="margin:0; color: var(--text-muted);">Nenhuma resposta registrada ainda.</p>';
      return;
    }

    const counts = new Map();
    allSubmissions.forEach((s) => {
      const area = formatChamadoArea(s.answers);
      counts.set(area, (counts.get(area) || 0) + 1);
    });

    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const max = sorted[0][1] || 1;

    ministryBars.innerHTML = sorted
      .map(([area, count]) => {
        const pct = Math.round((count / max) * 100);
        return `
        <div class="bar-row">
          <div style="font-weight: 700; color: var(--navy);">${escapeHtml(area)}</div>
          <div class="bar-track"><div class="bar-fill" style="width: ${pct}%"></div></div>
          <div style="text-align: right; font-weight: 800;">${count}</div>
        </div>`;
      })
      .join('');
  }

  function getFilteredSubmissions() {
    const q = searchInput.value.trim().toLowerCase();
    const area = areaFilter.value;
    const care = careFilter.value;

    return allSubmissions.filter((s) => {
      if (q) {
        const hay = `${s.fullName} ${s.currentRole} ${formatChamadoArea(s.answers)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (area && (!s.answers || s.answers.q1_chamado_area !== area)) {
        return false;
      }
      if (care === 'attention' && !needsCareConversation(s)) {
        return false;
      }
      if (
        (care === 'conversa_pendente' || care === 'conversa_realizada' || care === 'definido_2027') &&
        s.pastoralStatus !== care
      ) {
        return false;
      }
      return true;
    });
  }

  function renderTable() {
    const filtered = getFilteredSubmissions();
    resultCount.textContent = `${filtered.length} de ${allSubmissions.length} ficha(s)`;

    if (filtered.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; padding: 2rem; color: var(--text-muted);">
            Nenhuma ficha encontrada com os filtros atuais.
          </td>
        </tr>`;
      return;
    }

    tableBody.innerHTML = filtered
      .map((s) => {
        const a = s.answers || {};
        const attention = needsCareConversation(s);
        const dons = (a.q5_dons || []).slice(0, 3).join(', ') + ((a.q5_dons || []).length > 3 ? ` (+${a.q5_dons.length - 3})` : '');
        const depts = (a.q8_departamentos_anteriores || []).slice(0, 3).join(', ') + ((a.q8_departamentos_anteriores || []).length > 3 ? ` (+${a.q8_departamentos_anteriores.length - 3})` : '');
        const statusBadge = STATUS_LABELS[s.pastoralStatus] || 'Novo';

        return `
        <tr>
          <td>
            <strong>${escapeHtml(s.fullName)}</strong><br>
            <small style="color: var(--text-muted);">
              ${escapeHtml(s.currentRole || 'Sem função informada')}
              ${s.churchTenure ? ` • ${escapeHtml(s.churchTenure)}` : ''}
            </small><br>
            <div style="margin-top: 0.35rem; display: flex; gap: 0.3rem; flex-wrap: wrap;">
              <span class="pill pill-info">${escapeHtml(statusBadge)}</span>
              ${attention ? '<span class="pill pill-attention">Conversa individual</span>' : ''}
            </div>
          </td>
          <td>
            <strong>${escapeHtml(formatChamadoArea(a))}</strong><br>
            <small style="color: var(--text-muted);">${escapeHtml(a.q3_chamado_quando || '')}</small><br>
            <small style="color: var(--navy);">${escapeHtml(a.q4_confirmacao_pastoral ? 'Confirmação: ' + a.q4_confirmacao_pastoral : '')}</small>
          </td>
          <td>
            ${escapeHtml(dons || 'Não marcado')}
          </td>
          <td>
            <div>${escapeHtml(a.q9_avaliacao_funcao_atual || 'Sem avaliação')}</div>
            <small style="color: var(--text-muted);">${escapeHtml(depts)}</small>
          </td>
          <td>
            <div><strong>${escapeHtml(a.q14_disponibilidade || 'Não informada')}</strong></div>
            <small style="color: var(--text-muted);">${escapeHtml(a.q11_permanecer_ou_mudar || '')}</small><br>
            <small style="color: var(--text-muted);">${a.q12_disposto_outra_area ? 'Outra área: ' + escapeHtml(a.q12_disposto_outra_area) : ''}</small>
          </td>
          <td>
            <div>${a.q13_interesse_treinamento ? 'Treinamento: ' + escapeHtml(a.q13_interesse_treinamento) : '—'}</div>
            <small style="color: var(--text-muted);">${(a.q16_caracteristicas_obreiro || []).length} valores marcados</small>
          </td>
          <td class="no-print">
            <button type="button" class="btn btn-outline btn-sm view-btn" data-id="${s.id}">
              Ver ficha
            </button>
          </td>
        </tr>`;
      })
      .join('');

    tableBody.querySelectorAll('.view-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-id'));
        openDetailModal(id);
      });
    });
  }

  function openDetailModal(id) {
    const sub = allSubmissions.find((s) => s.id === id);
    if (!sub) return;
    activeSubmissionId = id;

    modalTitle.textContent = sub.fullName;
    modalSub.textContent = [
      sub.age ? `${sub.age} anos` : '',
      sub.currentRole ? `Função atual: ${sub.currentRole}` : '',
      sub.churchTenure ? `IPTDEM: ${sub.churchTenure}` : ''
    ]
      .filter(Boolean)
      .join(' • ');
    modalDate.textContent = `Enviado em ${formatDate(sub.createdAt)}`;

    modalStatusSelect.value = sub.pastoralStatus || 'novo';
    modalNotesInput.value = sub.pastoralNotes || '';
    saveReviewFeedback.textContent = '';

    const htmlSections = sections
      .map((sec) => {
        const itemsHtml = sec.fields
          .map((f) => {
            let val = f.topLevel ? sub[f.key] : sub.answers && sub.answers[f.key];
            if (Array.isArray(val)) {
              val = val.join(', ');
            }
            if (f.otherKey && sub.answers && sub.answers[f.otherKey]) {
              val = val ? `${val} (${sub.answers[f.otherKey]})` : sub.answers[f.otherKey];
            }
            if (f.extraTextKey && sub.answers && sub.answers[f.extraTextKey]) {
              val = val
                ? `${val}\nObservação: ${sub.answers[f.extraTextKey]}`
                : sub.answers[f.extraTextKey];
            }
            const display = val && String(val).trim() ? escapeHtml(val) : '<em style="color:#8a94a2;">Não respondido</em>';
            const isConfidential = f.key === 'q19_questao_pessoal_2027';

            return `
            <div class="qa-item" ${isConfidential ? 'style="background:#fdf6e7; padding:0.65rem 0.8rem; border-radius:10px; border:1px solid #e5ca93;"' : ''}>
              <div class="qa-q">${escapeHtml(f.label)} ${isConfidential ? '🔒' : ''}</div>
              <div class="qa-a">${display}</div>
            </div>`;
          })
          .join('');

        return `
        <div class="qa-section">
          <h3 class="section-badge" style="margin-bottom: 0.8rem;">Seção ${sec.number} — ${escapeHtml(sec.title)}</h3>
          ${itemsHtml}
        </div>`;
      })
      .join('');

    modalBody.innerHTML = htmlSections;
    detailModal.classList.add('open');
  }

  function closeDetailModal() {
    detailModal.classList.remove('open');
    activeSubmissionId = null;
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');
    const pin = pinInput.value.trim();
    const res = await fetch('/api/pastor/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      loginError.textContent = data.error || 'Senha incorreta.';
      loginError.classList.remove('hidden');
      return;
    }
    pinInput.value = '';
    await showDashboard();
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/pastor/logout', { method: 'POST' });
    allSubmissions = [];
    showLogin();
  });

  refreshBtn.addEventListener('click', loadSubmissions);
  printBtn.addEventListener('click', () => window.print());
  searchInput.addEventListener('input', renderTable);
  areaFilter.addEventListener('change', renderTable);
  careFilter.addEventListener('change', renderTable);
  closeModalBtn.addEventListener('click', closeDetailModal);

  detailModal.addEventListener('click', (e) => {
    if (e.target === detailModal) closeDetailModal();
  });

  saveReviewBtn.addEventListener('click', async () => {
    if (!activeSubmissionId) return;
    saveReviewFeedback.textContent = 'Salvando...';
    const res = await fetch(`/api/pastor/submissions/${activeSubmissionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pastoralStatus: modalStatusSelect.value,
        pastoralNotes: modalNotesInput.value
      })
    });
    if (!res.ok) {
      saveReviewFeedback.style.color = 'var(--danger)';
      saveReviewFeedback.textContent = 'Erro ao salvar.';
      return;
    }
    const data = await res.json();
    const idx = allSubmissions.findIndex((s) => s.id === activeSubmissionId);
    if (idx !== -1 && data.submission) {
      allSubmissions[idx] = data.submission;
    }
    saveReviewFeedback.style.color = 'var(--green)';
    saveReviewFeedback.textContent = 'Anotações salvas ✓';
    renderTable();
  });

  deleteRecordBtn.addEventListener('click', async () => {
    if (!activeSubmissionId) return;
    const confirmed = window.confirm(
      'Tem certeza que deseja excluir esta ficha permanentemente? Use apenas para remover envios de teste.'
    );
    if (!confirmed) return;

    const res = await fetch(`/api/pastor/submissions/${activeSubmissionId}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      closeDetailModal();
      await loadSubmissions();
    }
  });

  checkSession();
})();
