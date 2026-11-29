export const CHARACTERS = [['nova', 'Nova'], ['dash', 'Dash'], ['pulse', 'Pulse'], ['ace', 'Ace'], ['scout', 'Scout'], ['finn', 'Finn'], ['grim', 'Grim'], ['ghoul', 'Ghoul'], ['remy', 'Remy'], ['milo', 'Milo'], ['hex', 'Hex'], ['moss', 'Moss'], ];
export const characterOf = (n) => (Number.isInteger(n) && n >= 0 && n < CHARACTERS.length ? CHARACTERS[n][0] : 'nova');
export const numberOf = (id) => {
    const i = CHARACTERS.findIndex( ([c]) => c === id);
    return i < 0 ? 0 : i;
}
;
export const characterName = (id) => (CHARACTERS.find( ([c]) => c === id) || CHARACTERS[0])[1];
