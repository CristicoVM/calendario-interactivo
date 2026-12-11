// Script que fija el tema antes de pintar (sin 'use client': lo usa el layout del servidor).
export const THEME_KEY = 'nf-theme';
export const THEME_BOOT = `(function(){try{var p=localStorage.getItem('${THEME_KEY}');var d=p==='dark'||(p!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light'}catch(e){}})()`;
