/* Static data for the prototype: ingredient catalog, staples, recipes. */
(function (root) {
  // `art` is the file name in assets/illustrations (without extension).
  // `days` = estimated days of shelf life left, used for the freshness chips.
  const CATALOG = [
    { id: 'strawberry', name: 'Strawberries', emoji: '🍓', days: 3 },
    { id: 'coconut',    name: 'Coconut',      emoji: '🥥', days: 14 },
    { id: 'lemon',      name: 'Lemon',        emoji: '🍋', days: 2 },
    { id: 'salad',      name: 'Salad kit',    emoji: '🥬', days: 0 },
    { id: 'tomato',     name: 'Tomatoes',     emoji: '🍅', days: 1 },
    { id: 'blueberry',  name: 'Blueberries',  emoji: '🫐', days: 3 },
    { id: 'egg',        name: 'Eggs',         emoji: '🥚', days: 9 },
    { id: 'cheese',     name: 'Cheese',       emoji: '🧀', days: 12 },
    { id: 'mushroom',   name: 'Mushrooms',    emoji: '🍄', days: 2 }
  ];

  const STAPLES = [
    { id: 'oil',    name: 'Olive oil' },
    { id: 'garlic', name: 'Garlic' },
    { id: 'salt',   name: 'Salt & pepper' },
    { id: 'honey',  name: 'Honey' }
  ];

  // A recipe is offered when every ingredient in `needs` is among the picks.
  const RECIPES = [
    { id: 'tomato-melt', title: 'Tomato & mushroom cheese melt', time: 15, art: 'tomato',
      needs: ['tomato', 'mushroom', 'cheese'], staples: ['oil', 'garlic'],
      steps: ['Slice the mushrooms and tomatoes.', 'Sauté mushrooms in olive oil with garlic for 4 minutes.', 'Add tomatoes, cook 3 minutes, then top with cheese.', 'Cover until melted and serve hot.'] },
    { id: 'lemon-greens', title: 'Lemon greens with soft egg', time: 10, art: 'salad',
      needs: ['salad', 'lemon', 'egg'], staples: ['oil', 'salt'],
      steps: ['Boil the eggs for 6 minutes, then peel.', 'Toss the salad with lemon juice, oil, salt and pepper.', 'Top with halved eggs.'] },
    { id: 'tomato-eggs', title: 'Tomato scramble', time: 10, art: 'egg',
      needs: ['tomato', 'egg'], staples: ['oil', 'salt'],
      steps: ['Cook chopped tomatoes in oil for 4 minutes.', 'Pour in beaten eggs, stir gently.', 'Season and serve.'] },
    { id: 'lemon-mushroom', title: 'Lemon mushroom sauté', time: 12, art: 'mushroom',
      needs: ['mushroom', 'lemon'], staples: ['oil', 'garlic'],
      steps: ['Sear mushrooms in oil until golden.', 'Add garlic, then lemon juice.', 'Finish with zest.'] },
    { id: 'berry-parfait', title: 'Berry coconut parfait', time: 5, art: 'blueberry',
      needs: ['blueberry', 'strawberry', 'coconut'], staples: ['honey'],
      steps: ['Slice the strawberries.', 'Layer berries and coconut in a glass.', 'Drizzle with honey.'] },
    { id: 'strawberry-salad', title: 'Strawberry & cheese salad', time: 8, art: 'strawberry',
      needs: ['salad', 'strawberry', 'cheese'], staples: ['oil', 'honey'],
      steps: ['Tear the greens into a bowl.', 'Add sliced strawberries and shaved cheese.', 'Dress with oil and honey.'] },
    { id: 'lemon-berry', title: 'Lemon berry compote', time: 10, art: 'lemon',
      needs: ['lemon', 'blueberry'], staples: ['honey'],
      steps: ['Simmer berries with lemon juice for 6 minutes.', 'Sweeten with honey.', 'Serve warm or chilled.'] }
  ];


  // Demo receipt. `id` maps a line to the catalog; `skip` marks lines that are not perishable.
  const RECEIPT = {
    store: 'GREENLEAF MARKET', address: '1420 Alder St · Store 08', stamp: '11/28/26  18:42  REG 03',
    lines: [
      { raw: 'ORG BBY SPNCH 5OZ', price: '3.99', id: 'salad',      name: 'Baby spinach', qty: '5 oz · Produce',    conf: 0.98 },
      { raw: 'VINE TOMATO 1.5LB', price: '5.49', id: 'tomato',     name: 'Tomatoes',     qty: '1.5 lb · Produce',  conf: 0.96 },
      { raw: 'LEMONS 3CT',        price: '2.29', id: 'lemon',      name: 'Lemons',       qty: '3 ct · Produce',    conf: 0.94 },
      { raw: 'STRWBRY 1LB',       price: '4.99', id: 'strawberry', name: 'Strawberries', qty: 'Tap to confirm · Produce', conf: 0.78 },
      { raw: 'BLUBRY PNT',        price: '3.79', id: 'blueberry',  name: 'Blueberries',  qty: '1 pint · Produce',  conf: 0.92 },
      { raw: 'EGGS LRG 12CT',     price: '4.29', id: 'egg',        name: 'Eggs',         qty: '12 ct · Dairy',     conf: 0.99 },
      { raw: 'SHRP CHDR 8OZ',     price: '3.49', id: 'cheese',     name: 'Cheddar',      qty: '8 oz · Dairy',      conf: 0.95 },
      { raw: 'CRMN MSHRM 8OZ',    price: '2.99', id: 'mushroom',   name: 'Mushrooms',    qty: '8 oz · Produce',    conf: 0.93 },
      { raw: 'JASMINE RICE 2LB',  price: '4.49', skip: 'staple' },
      { raw: 'PAPER TWL 6RL',     price: '8.99', skip: 'skipped' }
    ]
  };

  root.PP = root.PP || {};
  root.PP.CATALOG = CATALOG;
  root.PP.STAPLES = STAPLES;
  root.PP.RECIPES = RECIPES;
  root.PP.RECEIPT = RECEIPT;
  root.PP.byId = (id) => CATALOG.find((c) => c.id === id);
  root.PP.freshness = (days) =>
    days <= 0 ? { label: 'Tonight', tone: 'tomato' }
    : days === 1 ? { label: 'Tomorrow', tone: 'tomato' }
    : days <= 3 ? { label: days + ' days', tone: 'amber' }
    : { label: days + ' days', tone: 'leaf' };
})(window);
