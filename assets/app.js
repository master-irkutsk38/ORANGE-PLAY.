const $ = (selector) => document.querySelector(selector);
let products = [];
let cart = [];

const money = (value) => `${Number(value).toLocaleString('ru-RU')} ₽`;
function toast(message) {
  const node = $('#toast');
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), 2400);
}

function render() {
  const query = ($('#search').value || '').trim().toLocaleLowerCase('ru');
  const platform = $('#platform').value;
  const sort = $('#sort').value;
  const list = products.filter((product) => {
    const nameMatch = product.name.toLocaleLowerCase('ru').includes(query);
    const platformMatch = platform === 'all' || product.platforms.includes(platform);
    return nameMatch && platformMatch;
  });
  if (sort === 'cheap') list.sort((a, b) => (a.prices[0]?.price ?? Infinity) - (b.prices[0]?.price ?? Infinity));
  if (sort === 'expensive') list.sort((a, b) => (b.prices[0]?.price ?? -1) - (a.prices[0]?.price ?? -1));
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  $('#result-count').textContent = `${list.length} ${list.length === 1 ? 'игра' : list.length < 5 ? 'игры' : 'игр'}`;
  $('#products').innerHTML = list.map((product) => {
    const tariff = product.prices[0];
    const confirmed = Boolean(tariff) && product.available !== false;
    const cover = product.image
      ? `<img src="${product.image}" alt="Обложка игры ${product.name}" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove();this.parentElement.classList.add('cover-fallback')">`
      : '';
    return `<article class="product-card">
      <div class="cover ${product.image ? '' : 'cover-fallback'}" style="--c1:${product.colors[0]};--c2:${product.colors[1]}">${cover}<span class="platform-badge">${product.platformLabel}</span><span class="cover-tag">ORANGE PLAY</span><div class="cover-title">${product.name}</div><span class="cover-glow"></span></div>
      <div class="product-info"><div class="genre">${product.genre}</div><h3>${product.name}</h3>
        <div class="price-line"><div>${tariff ? `<strong>${money(tariff.price)}</strong><small>${tariff.days} дней аренды</small>` : '<strong class="ask-price">Цена по запросу</strong><small>Уточним перед заказом</small>'}</div>
        <button class="add-button ${confirmed ? '' : 'ask-button'}" data-add="${product.id}" ${product.available === false ? 'disabled' : ''}>${product.available === false ? 'Занято' : confirmed ? 'В корзину' : 'Уточнить'}</button></div>
        <div class="availability ${product.available === false ? 'busy' : confirmed ? '' : 'pending'}">${product.status}</div>
      </div></article>`;
  }).join('') || '<p class="empty">Ничего не нашлось. Попробуй другой запрос.</p>';
}

function updateCart() {
  $('#cart-count').textContent = cart.length;
  $('#cart-total').textContent = money(cart.reduce((sum, item) => sum + (item.price || 0), 0));
  $('#cart-items').innerHTML = cart.length ? cart.map((item, index) => `<div class="cart-row"><div>${item.name}<small>${item.days ? `${item.days} дней · ${money(item.price)}` : 'Стоимость уточняется'}</small></div><button class="remove" data-remove="${index}">Убрать</button></div>`).join('') : '<p class="empty">Пока пусто. Выбери игру в каталоге.</p>';
}

$('#products').addEventListener('click', (event) => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  const product = products.find((entry) => entry.id === button.dataset.add);
  if (!product || product.available === false) return;
  const tariff = product.prices[0];
  if (!tariff) {
    toast(`Проверим цену и наличие: ${product.name}`);
    return;
  }
  cart.push({ name: product.name, price: tariff.price, days: tariff.days });
  updateCart();
  toast('Добавлено в корзину');
});
$('#cart-items').addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove]');
  if (button) { cart.splice(Number(button.dataset.remove), 1); updateCart(); }
});
$('#search').addEventListener('input', render);
$('#platform').addEventListener('change', render);
$('#sort').addEventListener('change', render);
$('#cart-open').addEventListener('click', () => document.body.classList.add('drawer-open'));
$('#cart-close').addEventListener('click', () => document.body.classList.remove('drawer-open'));
$('#backdrop').addEventListener('click', () => document.body.classList.remove('drawer-open'));
$('#checkout').addEventListener('click', () => toast('Оформление подключим после подтверждения условий аренды'));

fetch('data/products.json').then((response) => {
  if (!response.ok) throw new Error('catalog unavailable');
  return response.json();
}).then((data) => { products = data; render(); }).catch(() => {
  $('#result-count').textContent = 'Каталог не загружен';
  $('#products').innerHTML = '<p class="empty">Не удалось загрузить каталог. Попробуй обновить страницу.</p>';
});
updateCart();

