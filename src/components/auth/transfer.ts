export function transferLogin(transfer: { action: string; code: string }) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = transfer.action;
  const code = document.createElement('input');
  code.type = 'hidden';
  code.name = 'code';
  code.value = transfer.code;
  form.append(code);
  document.body.append(form);
  form.submit();
}
