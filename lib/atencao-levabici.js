'use strict';

/* Contagem de uso (totais por dia, sem identificar ninguém): diz ao
   lib/atencao.js o que a pessoa está fazendo. Vale pro app e pras páginas
   que o backend escreve (/empresa/<slug>, /onibus…).
   lib/atencao.js é cópia de pedalhidro/atencao (client/atencao.js): mudar lá. */
(() => {
  if (!window.Atencao) return;
  const aberta = (id) => {
    const el = document.getElementById(id);
    return !!el && !el.hidden;
  };
  Atencao.start({
    site: 'LEVABICI',
    hosts: ['levabici.pedalhidrografi.co'],
    idle: { READREVIEW: 180, WRITEREVIEW: 180 },
    activity: () => {
      if (aberta('view-form')) return 'WRITEREVIEW';
      if (aberta('view-company') || location.pathname.startsWith('/empresa/')) return 'READREVIEW';
      return 'BROWSE';
    },
  });
})();
