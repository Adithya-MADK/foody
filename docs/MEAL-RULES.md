# Restaurant menu rules

All amounts below are LKR. The API recalculates prices and ingredient usage; a client-supplied total is ignored.

## Rice and curry

| Main meal | White / red rice | Extra main portion |
|---|---:|---:|
| Chicken | 450 | 200 |
| Fish | 450 | 200 |
| Sausage | 400 | 100 |
| Egg | 380 | 80 |
| Vegetarian | 350 | — |

Yellow rice adds 50. Meat/egg meals include up to four secondary curries; a vegetarian meal includes up to five. The kitchen can have six, seven, eight or another supported subset of curries available that day. Included sides do not increase the base price. An extra secondary curry portion costs 80. Rice meals are a single portion and have no spice selector.

## Submarines

| Filling | Small | Large |
|---|---:|---:|
| BBQ chicken | 600 | 1,000 |
| Tandoori chicken | 600 | 1,000 |
| Masala chicken | 600 | 1,000 |
| Devilled sausage | 500 | 800 |
| Vegetarian | 400 | 700 |

Long submarine rolls with recipe-specific filling photos. Filling and portion selection only.

## Kottu

| Recipe | Regular | Full |
|---|---:|---:|
| Chicken | 750 | 1,200 |
| Egg | 600 | 1,000 |
| Veg | 450 | 750 |
| Seafood | 800 | 1,300 |
| Dolphin chicken | 850 | 1,300 |
| Dolphin seafood | 900 | 1,400 |
| Cheese chicken | 900 | 1,600 |
| Cheese egg | 800 | 1,200 |
| Cheese veg | 650 | 1,000 |
| Cheese seafood | 1,000 | 1,750 |

Prepared recipes: choose type and portion only. Custom extras/spice are rejected.

## Fried rice

| Recipe | Regular | Full |
|---|---:|---:|
| Chicken | 800 | 1,600 |
| Seafood | 900 | 1,800 |
| Sausage | 700 | 1,400 |
| Egg | 600 | 1,200 |

Fried rice extras, when selected, are charged after its recipe/portion price. For example regular chicken 800 + extra egg 120 = 920.

## Other initial prices

Burger Small 950 / Large 1,450; a large burger has two patties and a middle bun. Extra patty 450, cheese 180, fried egg 120. Pizza Regular 1,500 / Medium 2,200 / Large 2,900; extra cheese 180, mushrooms 200, chicken 450. Bakery items use their displayed fixed portion prices.

Burger, pizza, bakery and the default delivery fee are example catalogue prices carried forward from the prototype; confirm them with the restaurant before opening. Admin can edit menu portion prices, per-recipe prices and rice prices without a new app release. API stock recipes are the initial kitchen definitions; a production kitchen should calibrate ingredient quantities and waste yields.
