let products=window.Marketlane.products;
const {repository} = window.Marketlane;
const $ = selector => document.querySelector(selector);
const categories = ['All departments','Electronics','Home','Kitchen','Fashion','Sports','Beauty'];
const money = value => '$' + Number(value).toFixed(2);
const imageUrl = id => 'https://images.unsplash.com/' + (id || 'photo-1490312278390-ab64016e0aa9') + '?auto=format&fit=crop&w=700&q=80';
let activeCategory='All', cart={}, toastTimer;
const grid=$('#product-grid');
const priceFilter=()=>document.querySelector('input[name="price"]:checked').value;

function renderCategories(){
  $('#category-list').innerHTML=categories.map(category=>{const key=category==='All departments'?'All':category;const count=key==='All'?products.length:products.filter(item=>item.category===key).length;return '<button class="category-choice '+(activeCategory===key?'active':'')+'" data-category="'+key+'">'+category+'<span>'+count+'</span></button>';}).join('');
  $('#category-list').querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>setCategory(button.dataset.category)));
}
function setCategory(category){activeCategory=category==='All departments'?'All':category;renderCategories();renderProducts();$('#products').scrollIntoView({behavior:'smooth',block:'start'});}
function filteredProducts(){
  const query=$('#search-input').value.trim().toLowerCase(), department=$('#department').value, range=priceFilter();
  let list=products.filter(product=>{
    const text=(product.name+' '+product.category+' '+product.brand+' '+product.sku).toLowerCase();
    const categoryMatch=activeCategory==='All'||(activeCategory==="Today's deals"?(product.tag==='BEST SELLER'||product.tag==='GREAT VALUE'):product.category===activeCategory);
    const departmentMatch=department==='All'||product.category===department;
    const priceMatch=range==='all'||(range==='under25'&&product.price<25)||(range==='25to75'&&product.price>=25&&product.price<=75)||(range==='over75'&&product.price>75);
    return categoryMatch&&departmentMatch&&(!query||text.includes(query))&&priceMatch&&(!$('#rating-filter').checked||product.rating>=4);
  });
  const sort=$('#sort-select').value;
  if(sort==='price-low')list.sort((a,b)=>a.price-b.price);
  if(sort==='price-high')list.sort((a,b)=>b.price-a.price);
  if(sort==='rating')list.sort((a,b)=>b.rating-a.rating);
  return list;
}
function renderProducts(){
  const list=filteredProducts();
  grid.innerHTML=list.map(product=>'<article class="product-card"><div class="product-image"><img src="'+imageUrl(product.image)+'" alt="'+product.name+'" loading="lazy"/><span class="deal-tag">'+product.tag+'</span><button class="wishlist" data-wish="'+product.id+'" aria-label="Save '+product.name+'">♡</button></div><div class="product-details"><h3 class="product-title">'+product.name+'</h3><div class="product-rating"><span>'+'★'.repeat(Math.floor(product.rating))+(product.rating%1>=.5?'½':'')+'☆'.repeat(5-Math.ceil(product.rating))+'</span><small>'+product.rating+' ('+product.reviews.toLocaleString()+')</small></div><div class="product-price"><sup>$</sup>'+product.price.toFixed(2)+'</div><div class="product-meta">'+product.brand+' · '+(product.stock>0?'In stock':'Out of stock')+'</div><div class="delivery-copy">FREE delivery <strong>tomorrow</strong></div><button class="add-button" data-add="'+product.id+'" '+(product.stock<1?'disabled':'')+'>'+(product.stock<1?'Currently unavailable':'Add to cart')+'</button></div></article>').join('');
  $('#empty-state').hidden=list.length>0;$('#result-count').textContent=list.length+' '+(list.length===1?'result':'results');$('#clear-search').hidden=!$('#search-input').value;
  const title=activeCategory==='All'?'Popular right now':activeCategory==="Today's deals"?"Today's deals":activeCategory;
  $('#catalog-title').textContent=$('#search-input').value?'Results for “'+$('#search-input').value.trim()+'”':title;$('#crumb-category').textContent=activeCategory==='All'?'All products':activeCategory;
  grid.querySelectorAll('[data-add]').forEach(button=>button.addEventListener('click',()=>addToCart(button.dataset.add)));
  grid.querySelectorAll('[data-wish]').forEach(button=>button.addEventListener('click',()=>{button.classList.toggle('saved');button.textContent=button.classList.contains('saved')?'♥':'♡';showToast(button.classList.contains('saved')?'Saved to your favorites.':'Removed from favorites.');}));
}
function itemCount(){return Object.values(cart).reduce((sum,value)=>sum+value,0);}
async function addToCart(id){cart[id]=(cart[id]||0)+1;await repository.saveCart(cart);renderCart();showToast('Added to your cart.');}
function renderCart(){
  const count=itemCount();$('#cart-count').textContent=count;$('#drawer-count').textContent='('+count+' '+(count===1?'item':'items')+')';
  const entries=Object.entries(cart).filter(([,qty])=>qty>0);
  $('#cart-items').innerHTML=entries.map(([id,qty])=>{const product=products.find(item=>item.id===id);if(!product)return '';return '<div class="cart-row"><img src="'+imageUrl(product.image)+'" alt=""/><div><h3>'+product.name+'</h3><small>'+product.brand+'</small><div class="quantity-control"><button data-qty="'+id+'" data-delta="-1" aria-label="Decrease quantity">−</button><span>'+qty+'</span><button data-qty="'+id+'" data-delta="1" aria-label="Increase quantity">+</button></div></div><div><div class="row-price">'+money(product.price*qty)+'</div><button class="remove-item" data-remove="'+id+'">Remove</button></div></div>';}).join('');
  $('#cart-empty').style.display=count?'none':'flex';$('#cart-bottom').style.display=count?'block':'none';
  const subtotal=entries.reduce((sum,[id,qty])=>sum+(products.find(product=>product.id===id)?.price||0)*qty,0);$('#subtotal').textContent=money(subtotal);$('#checkout-total').textContent=money(subtotal);
  $('#delivery-progress').textContent=subtotal>=50?'You qualify for free delivery.':'Add '+money(50-subtotal)+' for free delivery.';
  $('#cart-items').querySelectorAll('[data-qty]').forEach(button=>button.addEventListener('click',async()=>{const id=button.dataset.qty;cart[id]+=Number(button.dataset.delta);if(cart[id]<=0)delete cart[id];await repository.saveCart(cart);renderCart();}));
  $('#cart-items').querySelectorAll('[data-remove]').forEach(button=>button.addEventListener('click',async()=>{delete cart[button.dataset.remove];await repository.saveCart(cart);renderCart();}));
}
function showToast(message){const toast=$('#toast');toast.textContent=message;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),1800);}
function closeCart(){if(!$('#cart-drawer').classList.contains('open'))return;$('#cart-drawer').classList.remove('open');$('#overlay').classList.remove('show');$('#cart-drawer').setAttribute('aria-hidden','true');document.body.style.overflow='';}
function closeModals(){document.querySelectorAll('.modal.open').forEach(modal=>{modal.classList.remove('open');modal.setAttribute('aria-hidden','true');});}
function closeAll(){closeCart();closeModals();document.body.style.overflow='';}
function openCart(){closeModals();$('#cart-drawer').classList.add('open');$('#overlay').classList.add('show');$('#cart-drawer').setAttribute('aria-hidden','false');document.body.style.overflow='hidden';}
function openModal(id){closeCart();closeModals();$(id).classList.add('open');$(id).setAttribute('aria-hidden','false');document.body.style.overflow='hidden';}
function clearFilters(){activeCategory='All';$('#search-input').value='';$('#department').value='All';$('#sort-select').value='featured';$('#rating-filter').checked=false;document.querySelector('input[name="price"][value="all"]').checked=true;renderCategories();renderProducts();}
function renderOrders(orders){const host=$('#account-orders');host.replaceChildren();if(!orders.length){const empty=document.createElement('p');empty.className='account-empty';empty.textContent='No demo orders were found for this email yet.';host.append(empty);return;}orders.forEach(order=>{const row=document.createElement('div');row.className='account-order';const heading=document.createElement('strong');heading.textContent='Order '+order.id+' · '+money(order.total);const detail=document.createElement('span');detail.textContent=order.status+' · '+new Date(order.createdAt).toLocaleDateString()+' · '+order.items.length+' product'+(order.items.length===1?'':'s');row.append(heading,detail);host.append(row);});}

$('#search-form').addEventListener('submit',event=>{event.preventDefault();renderProducts();$('#products').scrollIntoView({behavior:'smooth'});});
$('#search-input').addEventListener('input',renderProducts);$('#department').addEventListener('change',()=>{activeCategory='All';renderCategories();renderProducts();});
$('#sort-select').addEventListener('change',renderProducts);$('#rating-filter').addEventListener('change',renderProducts);document.querySelectorAll('input[name="price"]').forEach(input=>input.addEventListener('change',renderProducts));
document.querySelectorAll('.nav-strip [data-category]').forEach(link=>link.addEventListener('click',()=>setCategory(link.dataset.category)));
$('#all-departments').addEventListener('click',()=>setCategory('All'));$('#reset-filters').addEventListener('click',clearFilters);$('#empty-reset').addEventListener('click',clearFilters);$('#clear-search').addEventListener('click',()=>{$('#search-input').value='';renderProducts();});
$('#open-cart').addEventListener('click',openCart);$('#close-cart').addEventListener('click',closeAll);$('#overlay').addEventListener('click',closeAll);$('#continue-shopping').addEventListener('click',()=>{closeAll();$('#products').scrollIntoView({behavior:'smooth'});});
$('#checkout-button').addEventListener('click',()=>{if(itemCount())openModal('#checkout-modal');});
$('#checkout-form').addEventListener('submit',async event=>{event.preventDefault();const form=new FormData(event.currentTarget);const input={name:String(form.get('name')).trim(),email:String(form.get('email')).trim(),address:String(form.get('address')).trim()};try{const lines=Object.entries(cart).map(([productId,quantity])=>({productId,quantity}));const result=await repository.createOrder(input,lines);cart=await repository.getCart();renderCart();$('#checkout-form-view').hidden=true;$('#order-success').hidden=false;$('#order-confirmation').textContent='Your demo order '+result.order.id+' is placed. It is saved in this browser and will appear in Account & Orders.';event.currentTarget.reset();}catch(error){showToast(error.message||'Could not place your order.');}});
$('#finish-order').addEventListener('click',()=>{closeAll();$('#checkout-form-view').hidden=false;$('#order-success').hidden=true;});
$('#account-button').addEventListener('click',()=>openModal('#account-modal'));$('#orders-button').addEventListener('click',()=>openModal('#account-modal'));
$('#account-form').addEventListener('submit',async event=>{event.preventDefault();const email=String(new FormData(event.currentTarget).get('email')).trim();renderOrders(await repository.getOrdersByEmail(email));});
document.querySelectorAll('[data-close-modal]').forEach(button=>button.addEventListener('click',closeAll));document.querySelectorAll('.modal').forEach(modal=>modal.addEventListener('click',event=>{if(event.target===modal)closeAll();}));
$('#newsletter-form').addEventListener('submit',event=>{event.preventDefault();$('#newsletter-note').textContent='Thanks — you’re on the demo list.';event.currentTarget.reset();});
$('.delivery-location').addEventListener('click',()=>{const place=window.prompt('Enter a delivery city or ZIP code:');if(place&&place.trim())$('#delivery-place').textContent=place.trim();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeAll();});
(async function init(){
  cart=await repository.getCart();
  try { products=await repository.getProducts(); }
  catch (error) { showToast(error.message+' Showing the bundled catalog.'); }
  renderCategories();renderProducts();renderCart();
})();
