const ESCAPE = String.fromCharCode(27);
const STYLING = new RegExp(`${ESCAPE}\\[[0-9;?]*[a-zA-Z]`, 'g');

export const withoutStyling = (text: string): string => text.replace(STYLING, '');
