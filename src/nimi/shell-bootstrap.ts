import '@nimiplatform/app-shell';

const MONICA_APP_ID = 'io.github.nimiplatform.monica';

export function ensureMonicaNimiShellElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let shell = document.querySelector('nimi-shell');
  if (!shell) {
    shell = document.createElement('nimi-shell');
    shell.setAttribute('app-id', MONICA_APP_ID);
    document.body.prepend(shell);
  }
  return shell as HTMLElement;
}

ensureMonicaNimiShellElement();
