// Compras — secções do supermercado e lista inicial do que se compra para a casa (a pessoa pode mudar tudo na app).
(function (raiz) {
  const SECCOES = [
    { id: 'legumes', nome: 'Frutas e legumes', icone: '🥕' },
    { id: 'talho', nome: 'Talho', icone: '🥩' },
    { id: 'peixaria', nome: 'Peixaria', icone: '🐟' },
    { id: 'charcutaria', nome: 'Charcutaria', icone: '🥓' },
    { id: 'laticinios', nome: 'Laticínios e ovos', icone: '🥛' },
    { id: 'padaria', nome: 'Padaria', icone: '🥖' },
    { id: 'mercearia', nome: 'Mercearia', icone: '🍝' },
    { id: 'temperos', nome: 'Temperos e molhos', icone: '🧂' },
    { id: 'congelados', nome: 'Congelados', icone: '🧊' },
    { id: 'bebidas', nome: 'Bebidas', icone: '🧃' },
    { id: 'bebe', nome: 'Bebé e criança', icone: '🍼' },
    { id: 'limpeza', nome: 'Limpeza', icone: '🧽' },
    { id: 'higiene', nome: 'Higiene', icone: '🧴' },
    { id: 'casa', nome: 'Casa e outros', icone: '🏠' },
  ];

  const CATALOGO = {
    legumes: ['Bananas', 'Maçãs', 'Peras', 'Laranjas', 'Tangerinas', 'Kiwis', 'Uvas', 'Morangos', 'Batata', 'Batata-doce',
      'Cebola', 'Alho', 'Cenoura', 'Tomate', 'Alface', 'Pepino', 'Courgette', 'Brócolos', 'Abóbora', 'Couve', 'Pimento', 'Limão'],
    talho: ['Peito de frango', 'Coxas de frango', 'Carne picada', 'Bifes de peru', 'Febras de porco'],
    peixaria: ['Salmão', 'Dourada'],
    charcutaria: ['Fiambre', 'Peito de peru fatiado', 'Queijo fatiado', 'Salsichas', 'Chouriço'],
    laticinios: ['Leite', 'Iogurtes', 'Iogurtes para criança', 'Queijo fresco', 'Queijo ralado', 'Manteiga', 'Natas', 'Ovos'],
    padaria: ['Pão', 'Pão de forma', 'Tostas', 'Cereais', 'Bolachas Maria'],
    mercearia: ['Arroz', 'Massa', 'Esparguete', 'Massinhas para sopa', 'Feijão (lata)', 'Grão-de-bico (lata)', 'Atum (lata)',
      'Polpa de tomate', 'Azeite', 'Óleo', 'Farinha', 'Açúcar', 'Café', 'Chá', 'Compota', 'Bolachas'],
    temperos: ['Sal', 'Pimenta', 'Louro', 'Orégãos', 'Colorau', 'Caril', 'Ketchup', 'Maionese', 'Vinagre'],
    congelados: ['Ervilhas', 'Legumes para sopa', 'Espinafres', 'Pescada', 'Douradinhos', 'Gelados'],
    bebidas: ['Água', 'Sumos', 'Leite com chocolate'],
    bebe: ['Fraldas', 'Fraldas da criança', 'Toalhitas', 'Leite de fórmula', 'Papas', 'Boiões de fruta',
      'Saquetas de fruta', 'Creme da muda da fralda'],
    limpeza: ['Detergente da loiça', 'Pastilhas da máquina da loiça', 'Detergente da roupa', 'Amaciador', 'Lixívia',
      'Limpa-vidros', 'Desengordurante', 'Esponjas', 'Sacos do lixo', 'Papel de cozinha', 'Papel higiénico',
      'Película aderente', 'Papel de alumínio'],
    higiene: ['Gel de banho', 'Champô', 'Champô para criança', 'Pasta de dentes', 'Pasta de dentes de criança',
      'Escovas de dentes', 'Desodorizante', 'Lenços', 'Cotonetes'],
    casa: ['Pilhas', 'Guardanapos'],
  };

  const exp = { SECCOES, CATALOGO };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
  else Object.assign(raiz, exp);
})(this);
