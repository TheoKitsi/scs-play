// Expected public catalog, independent of the runtime configuration.
export const publicModes = ['klassik', 'beginner', 'mix', 'expert', 'mathe', 'wissen', 'memo', 'sequenz', 'stroop', 'fokus', 'chaos'];
export const standardModes = publicModes.filter(mode => mode !== 'mix');
