// Shared question definitions for Projeto Ebenezer 2027 (IPTDEM)
// Used by both the public worker form (app.js) and the pastoral dashboard (pastor.js).

window.EBENEZER_SECTIONS = [
  {
    id: 'sec1',
    number: 1,
    title: 'Identificação do obreiro',
    subtitle: 'Conte um pouco sobre quem você é e sua caminhada na IPTDEM.',
    fields: [
      {
        key: 'fullName',
        topLevel: true,
        required: true,
        type: 'text',
        label: 'Nome completo',
        hint: 'Escreva seu nome e sobrenome para que o pastor possa identificar sua ficha.',
        placeholder: 'Ex.: Maria da Silva Oliveira'
      },
      {
        key: 'age',
        topLevel: true,
        type: 'text',
        inputMode: 'numeric',
        label: 'Idade',
        hint: 'Opcional — apenas números (ex.: 42).',
        placeholder: 'Ex.: 42'
      },
      {
        key: 'churchTenure',
        topLevel: true,
        type: 'radio',
        label: 'Há quanto tempo congrega na IPTDEM?',
        options: [
          'Menos de 1 ano',
          '1 a 3 anos',
          '3 a 5 anos',
          '5 a 10 anos',
          'Mais de 10 anos'
        ]
      },
      {
        key: 'currentRole',
        topLevel: true,
        type: 'text',
        label: 'Qual sua função atual na igreja?',
        hint: 'Se ainda não exerce uma função fixa, pode escrever "Ainda não exerço" ou deixar em branco.',
        placeholder: 'Ex.: Diaconisa, Recepção, Louvor, Intercessão...'
      },
      {
        key: 'roleTenure',
        topLevel: true,
        type: 'radio',
        label: 'Há quanto tempo exerce essa função?',
        options: [
          'Ainda não exerço função',
          'Menos de 1 ano',
          '1 a 3 anos',
          '3 a 5 anos',
          'Mais de 5 anos'
        ]
      }
    ]
  },
  {
    id: 'sec2',
    number: 2,
    title: 'Meu chamado ministerial',
    subtitle: 'Queremos ouvir como Deus tem falado ao seu coração sobre servir na casa do Senhor.',
    fields: [
      {
        key: 'q1_chamado_area',
        type: 'radio',
        label: '1. Em qual área você sente maior inclinação ou chamado para servir?',
        otherKey: 'q1_chamado_outra',
        otherTrigger: 'Outra.',
        otherPlaceholder: 'Escreva qual é a outra área...',
        options: [
          'Ensino da Palavra',
          'Louvor e adoração',
          'Intercessão e oração',
          'Evangelismo',
          'Discipulado',
          'Aconselhamento e acolhimento',
          'Visitação',
          'Recepção',
          'Ação social',
          'Organização de eventos',
          'Comunicação e mídias',
          'Liderança ministerial',
          'Apoio aos cultos',
          'Outra.'
        ]
      },
      {
        key: 'q2_chamado_motivo',
        type: 'textarea',
        label: '2. O que faz você acreditar que possui esse chamado?',
        hint: 'Escreva com suas próprias palavras, de forma simples.',
        placeholder: 'Conte o que você sente no coração ou já percebeu na prática...'
      },
      {
        key: 'q3_chamado_quando',
        type: 'radio',
        label: '3. Quando você percebeu essa inclinação para servir nessa área?',
        options: [
          'Desde o início da minha caminhada cristã.',
          'Durante meu crescimento espiritual.',
          'Depois de uma experiência específica com Deus.',
          'Através de oportunidades de serviço.',
          'Por incentivo e reconhecimento de outras pessoas.',
          'Ainda estou descobrindo.'
        ]
      },
      {
        key: 'q4_confirmacao_pastoral',
        type: 'radio',
        label: '4. Você já recebeu alguma confirmação ou orientação pastoral relacionada ao seu chamado?',
        extraTextKey: 'q4_confirmacao_detalhes',
        extraTextLabel: 'Se desejar, conte um pouco mais:',
        extraTextPlaceholder: 'Espaço opcional para contar como foi essa confirmação ou orientação...',
        options: [
          'Sim.',
          'Não.',
          'Estou em processo de discernimento.'
        ]
      }
    ]
  },
  {
    id: 'sec3',
    number: 3,
    title: 'Dons e habilidades',
    subtitle: 'Cada irmão recebeu dons preciosos de Deus. Reconheça os seus sem timidez.',
    fields: [
      {
        key: 'q5_dons',
        type: 'checkbox',
        label: '5. Quais dons ou habilidades você reconhece em si?',
        otherKey: 'q5_dons_outra',
        otherTrigger: 'Outra.',
        otherPlaceholder: 'Escreva qual outro dom ou habilidade...',
        options: [
          'Ensino e explicação da Bíblia.',
          'Facilidade para aconselhar e ouvir.',
          'Oração e intercessão.',
          'Evangelização.',
          'Liderança e coordenação.',
          'Organização e planejamento.',
          'Música e louvor.',
          'Comunicação.',
          'Acolhimento de pessoas.',
          'Visitação e assistência.',
          'Trabalho em equipe.',
          'Disposição para tarefas práticas.',
          'Outra.'
        ]
      },
      {
        key: 'q6_habilidade_mais_desenvolvida',
        type: 'textarea',
        label: '6. Qual dessas habilidades você considera mais desenvolvida? Por quê?',
        placeholder: 'Ex.: Tenho facilidade para acolher pessoas porque gosto de conversar e fazer todos se sentirem bem...'
      },
      {
        key: 'q7_atividade_melhor_contribui',
        type: 'textarea',
        label: '7. Em qual atividade você sente que consegue contribuir melhor?',
        placeholder: 'Conte em que tarefa ou momento você sente que ajuda mais a igreja...'
      }
    ]
  },
  {
    id: 'sec4',
    number: 4,
    title: 'Minha experiência ministerial',
    subtitle: 'Conte por onde você já passou e como tem sido sua caminhada servindo.',
    fields: [
      {
        key: 'q8_departamentos_anteriores',
        type: 'checkbox',
        label: '8. Em quais departamentos ou atividades você já trabalhou?',
        otherKey: 'q8_departamentos_outros',
        otherTrigger: 'Outros.',
        otherPlaceholder: 'Escreva quais outros departamentos ou atividades...',
        options: [
          'Escola Bíblica.',
          'Louvor.',
          'Círculo de Oração.',
          'Intercessão.',
          'Evangelismo.',
          'Recepção.',
          'Visitação.',
          'Organização de cultos e eventos.',
          'Comunicação.',
          'Liderança.',
          'Outros.'
        ]
      },
      {
        key: 'q9_avaliacao_funcao_atual',
        type: 'radio',
        label: '9. Como você avalia sua experiência na função atual?',
        options: [
          'Muito boa.',
          'Boa.',
          'Preciso de mais capacitação.',
          'Tenho encontrado dificuldades.',
          'Gostaria de experimentar outra área.'
        ]
      },
      {
        key: 'q10_dificuldades_ministerio',
        type: 'textarea',
        label: '10. Existe alguma dificuldade que esteja enfrentando no exercício do seu ministério?',
        hint: 'Se não houver dificuldades, pode escrever "Nenhuma" ou deixar em branco.',
        placeholder: 'Pode falar com sinceridade e tranquilidade...'
      }
    ]
  },
  {
    id: 'sec5',
    number: 5,
    title: 'Disponibilidade e disposição',
    subtitle: 'Ajude a liderança a entender seu momento atual e seus horários.',
    fields: [
      {
        key: 'q11_permanecer_ou_mudar',
        type: 'radio',
        label: '11. Você gostaria de permanecer na função atual ou experimentar outra área?',
        options: [
          'Desejo permanecer.',
          'Gostaria de mudar de departamento.',
          'Gostaria de atuar em mais de uma área.',
          'Estou aberto à orientação pastoral.'
        ]
      },
      {
        key: 'q12_disposto_outra_area',
        type: 'radio',
        label: '12. Você estaria disposto a servir em uma área diferente daquela que escolheu?',
        options: [
          'Sim.',
          'Não.',
          'Depende da função e da disponibilidade.'
        ]
      },
      {
        key: 'q13_interesse_treinamento',
        type: 'radio',
        label: '13. Você teria interesse em participar de treinamentos e capacitações ministeriais?',
        options: [
          'Sim.',
          'Não.',
          'Talvez.'
        ]
      },
      {
        key: 'q14_disponibilidade',
        type: 'radio',
        label: '14. Qual sua disponibilidade para as atividades da igreja?',
        options: [
          'Durante a semana.',
          'Aos finais de semana.',
          'Em dias específicos.',
          'Conforme a escala.',
          'Minha disponibilidade é limitada atualmente.'
        ]
      }
    ]
  },
  {
    id: 'sec6',
    number: 6,
    title: 'Compromisso com a obra',
    subtitle: 'Refletindo juntos sobre o propósito e a responsabilidade do serviço cristão.',
    fields: [
      {
        key: 'q15_significado_servir',
        type: 'textarea',
        label: '15. O que significa servir a Deus através de um ministério?',
        placeholder: 'Escreva com o coração o que representa para você servir na casa de Deus...'
      },
      {
        key: 'q16_caracteristicas_obreiro',
        type: 'checkbox',
        label: '16. Na sua opinião, quais características são indispensáveis para um obreiro?',
        options: [
          'Compromisso.',
          'Fidelidade.',
          'Humildade.',
          'Pontualidade.',
          'Responsabilidade.',
          'Amor pelas pessoas.',
          'Unidade.',
          'Maturidade espiritual.',
          'Disposição para aprender.',
          'Submissão à orientação bíblica e à liderança pastoral.'
        ]
      },
      {
        key: 'q17_melhorar_organizacao',
        type: 'textarea',
        label: '17. O que você acredita que poderia melhorar na organização dos ministérios da igreja?',
        placeholder: 'Compartilhe sugestões simples que possam abençoar a igreja...'
      }
    ]
  },
  {
    id: 'sec7',
    number: 7,
    title: 'Considerações pessoais',
    subtitle: 'Um espaço aberto e reservado para você conversar com o pastor.',
    fields: [
      {
        key: 'q18_area_sem_oportunidade',
        type: 'textarea',
        label: '18. Existe alguma área em que você gostaria de servir, mas ainda não teve oportunidade?',
        placeholder: 'Se houver alguma área no seu coração, escreva aqui...'
      },
      {
        key: 'q19_questao_pessoal_2027',
        type: 'textarea',
        label: '19. Existe alguma questão pessoal ou circunstância que gostaria que o pastor considerasse na organização ministerial de 2027?',
        privacyNotice: 'Fique tranquilo(a): esta resposta será tratada com total discrição e sigilo apenas pelo pastor.',
        placeholder: 'Ex.: questões de saúde, trabalho, família, horários ou qualquer situação pessoal...'
      },
      {
        key: 'q20_mensagem_lideranca',
        type: 'textarea',
        label: '20. Deixe uma mensagem, sugestão ou consideração que gostaria de compartilhar com a liderança.',
        placeholder: 'Espaço livre para deixar sua palavra à liderança...'
      }
    ]
  }
];
