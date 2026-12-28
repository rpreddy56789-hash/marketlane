/* The browser demo uses local data when opened as a file. The Node app uses PostgreSQL APIs. */
(function (global) {
  const products = [
    {id:'ML-1001',sku:'EL-1001',name:'Noise Cancelling Wireless Headphones',category:'Electronics',price:79.99,rating:4.6,reviews:1284,tag:'BEST SELLER',stock:32,brand:'Soundwell',image:'photo-1505740420928-5e560c06d30e'},
    {id:'ML-1002',sku:'HM-1002',name:'Soft Knit Throw Blanket',category:'Home',price:42.50,rating:4.8,reviews:643,tag:'TOP RATED',stock:48,brand:'Hearth & Home',image:'photo-1600210492486-724fe5c67fb0'},
    {id:'ML-1003',sku:'KT-1003',name:'Everyday Stoneware Mug Set, 4 Pack',category:'Kitchen',price:24.99,rating:4.7,reviews:852,tag:'GREAT VALUE',stock:74,brand:'Tablecraft',image:'photo-1514228742587-6b1558fcca3d'},
    {id:'ML-1004',sku:'EL-1004',name:'Portable Bluetooth Speaker',category:'Electronics',price:34.95,rating:4.5,reviews:2091,tag:'POPULAR',stock:21,brand:'Soundwell',image:'photo-1608043152269-423dbba4e7e1'},
    {id:'ML-1005',sku:'HM-1005',name:'Minimal Ceramic Table Lamp',category:'Home',price:58.00,rating:4.4,reviews:327,tag:'NEW FIND',stock:16,brand:'Northlight',image:'photo-1507473885765-e6ed057f782c'},
    {id:'ML-1006',sku:'FA-1006',name:'Everyday Canvas Tote Bag',category:'Fashion',price:19.99,rating:4.6,reviews:415,tag:'CUSTOMER PICK',stock:90,brand:'Good Things Co.',image:'photo-1590874103328-eac38a683ce7'},
    {id:'ML-1007',sku:'SP-1007',name:'Insulated Stainless Steel Bottle',category:'Sports',price:27.50,rating:4.8,reviews:1103,tag:'BEST SELLER',stock:56,brand:'Trailmark',image:'photo-1602143407151-7111542de6e8'},
    {id:'ML-1008',sku:'KT-1008',name:'Acacia Wood Serving Board',category:'Kitchen',price:36.00,rating:4.5,reviews:298,tag:'SMALL BATCH',stock:27,brand:'Tablecraft',image:'photo-1603199506016-b9a594b593c0'},
    {id:'ML-1009',sku:'BE-1009',name:'Daily Ritual Skincare Set',category:'Beauty',price:49.00,rating:4.7,reviews:734,tag:'BUNDLE & SAVE',stock:39,brand:'Kindred Skin',image:'photo-1608248543803-ba4f8c70ae0b'},
    {id:'ML-1010',sku:'HM-1010',name:'Woven Storage Basket, Large',category:'Home',price:31.99,rating:4.6,reviews:508,tag:'CUSTOMER PICK',stock:43,brand:'Hearth & Home',image:'photo-1595428774223-ef52624120d2'},
    {id:'ML-1011',sku:'SP-1011',name:'Lightweight Daypack',category:'Sports',price:64.95,rating:4.4,reviews:376,tag:'READY TO GO',stock:18,brand:'Trailmark',image:'photo-1553062407-98eeb64c6a62'},
    {id:'ML-1012',sku:'FA-1012',name:'Classic Everyday Sunglasses',category:'Fashion',price:45.00,rating:4.3,reviews:917,tag:'TRENDING',stock:29,brand:'Good Things Co.',image:'photo-1511499767150-a48a237f0083'},
    {id:'ML-1013',sku:'SP-1013',name:'Everyday Resistance Band Set',category:'Sports',price:18.99,rating:4.5,reviews:219,tag:'HOME WORKOUT',stock:42,brand:'Trailmark',image:'photo-1517836357463-d25dfeac3438'},
    {id:'ML-1014',sku:'KT-1014',name:'Acacia Wood Utensil Set, 5 Piece',category:'Kitchen',price:29.50,rating:4.6,reviews:187,tag:'KITCHEN FAVORITE',stock:33,brand:'Tablecraft',image:'photo-1556911220-bff31c812dba'},
    {id:'ML-1015',sku:'BE-1015',name:'Hydrating Daily Moisturizer',category:'Beauty',price:22.00,rating:4.7,reviews:403,tag:'DAILY ESSENTIAL',stock:51,brand:'Kindred Skin',image:'photo-1608248543803-ba4f8c70ae0b'},
    {id:'ML-1016',sku:'FA-1016',name:'Everyday Leather Crossbody Bag',category:'Fashion',price:54.00,rating:4.6,reviews:266,tag:'NEW ARRIVAL',stock:17,brand:'Good Things Co.',image:'photo-1548036328-c9fa89d128fa'}
  ];
  const STORE_KEY = 'marketlane-store-v1';
  const TOKEN_KEY = 'marketlane-order-tokens-v1';
  const CART_TOKEN_KEY = 'marketlane-cart-token-v1';
  const API_BASE = global.location.protocol === 'file:' ? null : '/api/v1';
  function read() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {cart:{},customers:[],orders:[]}; } catch (_) { return {cart:{},customers:[],orders:[]}; } }
  function write(state) { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  function readTokens() { try { return JSON.parse(localStorage.getItem(TOKEN_KEY)) || {}; } catch (_) { return {}; } }
  async function request(path, options) {
    const response = await fetch(API_BASE + path, options);
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(data.error || 'The store could not reach its backend.');
    return data;
  }
  const repository = {
    async getProducts() {
      if (!API_BASE) return products.map(product => ({...product}));
      return (await request('/products')).products;
    },
    async getCart() {
      if (!API_BASE) return {...read().cart};
      let token=localStorage.getItem(CART_TOKEN_KEY);
      const data=await request('/cart',token?{headers:{'X-Cart-Token':token}}:{});
      if(data.cartToken){token=data.cartToken;localStorage.setItem(CART_TOKEN_KEY,token);}
      const cart=Object.fromEntries(data.items.map(item=>[item.productId,item.quantity]));
      const state=read();state.cart=cart;write(state);
      return cart;
    },
    async saveCart(cart) {
      if (API_BASE) {
        let token=localStorage.getItem(CART_TOKEN_KEY);
        if(!token){await this.getCart();token=localStorage.getItem(CART_TOKEN_KEY);}
        const items=Object.entries(cart).filter(([,quantity])=>quantity>0).map(([productId,quantity])=>({productId,quantity}));
        await request('/cart',{method:'PUT',headers:{'Content-Type':'application/json','X-Cart-Token':token},body:JSON.stringify({items})});
      }
      const state=read();state.cart=cart;write(state);return cart;
    },
    async createOrder(customerInput, lines) {
      if (API_BASE) {
        const cartToken=localStorage.getItem(CART_TOKEN_KEY);
        const data = await request('/orders', {method:'POST',headers:{'Content-Type':'application/json','X-Cart-Token':cartToken||''},body:JSON.stringify(customerInput)});
        const tokens = readTokens();
        tokens[customerInput.email.trim().toLowerCase()] = data.accessToken;
        localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
        const state=read();state.cart={};write(state);
        return data;
      }
      const state=read();
      let customer=state.customers.find(item=>item.email.toLowerCase()===customerInput.email.toLowerCase());
      if(!customer){customer={id:'CUS-'+Date.now(),name:customerInput.name,email:customerInput.email,createdAt:new Date().toISOString()};state.customers.push(customer);}
      else customer.name=customerInput.name;
      const items=lines.map(line=>{const product=products.find(item=>item.id===line.productId);if(!product)throw new Error('A product in this order is unavailable.');return {productId:product.id,sku:product.sku,name:product.name,unitPrice:product.price,quantity:line.quantity};});
      const subtotal=items.reduce((sum,item)=>sum+item.unitPrice*item.quantity,0);
      const order={id:'ML-'+new Date().getFullYear()+'-'+String(Date.now()).slice(-6),customerId:customer.id,items,subtotal,total:subtotal,status:'Placed',shippingAddress:customerInput.address,createdAt:new Date().toISOString()};
      state.orders.unshift(order);state.cart={};write(state);return {customer,order};
    },
    async getOrdersByEmail(email) {
      const normalized=email.trim().toLowerCase();
      if (API_BASE) {
        const token=readTokens()[normalized];
        if (!token) return [];
        return (await request('/orders?email='+encodeURIComponent(normalized),{headers:{Authorization:'Bearer '+token}})).orders;
      }
      const state=read();const customer=state.customers.find(item=>item.email.toLowerCase()===normalized);return customer?state.orders.filter(order=>order.customerId===customer.id):[];
    },
    async getCustomerByEmail(email) { const state=read();return state.customers.find(item=>item.email.toLowerCase()===email.trim().toLowerCase())||null; }
  };
  global.Marketlane = {products, repository};
})(window);
