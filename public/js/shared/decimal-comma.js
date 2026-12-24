/** Tizedesvessző a szám-mezőkben.

    A type="number" mező a vesszőt csak magyar nyelvű böngészőben fogadja el
    tizedesjelnek. Máshol eldobja, a számjegyeket viszont megtartja: a „82,5"
    kilóból 825 lett. A pont minden nyelven jó, ezért a vessző helyére az kerül. */

const insertText = (text) => document.execCommand('insertText', false, text);

function replaceDecimalComma(event, insert = insertText) {
  if (event.data !== ',' || event.target?.type !== 'number') return;
  event.preventDefault();
  insert('.');
}

const setupDecimalComma = () =>
  document.addEventListener('beforeinput', (event) => replaceDecimalComma(event));

export { replaceDecimalComma, setupDecimalComma };
