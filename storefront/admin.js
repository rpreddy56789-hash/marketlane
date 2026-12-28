(function () {
  const $ = selector => document.querySelector(selector);
  let adminKey = '';
  let products = [];

  async function request(path, options = {}) {
    const headers = { Authorization: 'Bearer ' + adminKey, ...(options.headers || {}) };
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api/v1/admin' + path, { ...options, headers });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(data.error || 'The admin request could not be completed.');
    return data;
  }

  function setMessage(selector, message, isError = false) {
    const element = $(selector);
    element.textContent = message;
    element.classList.toggle('error', isError);
  }

  function money(value) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
  }

  function textCell(value, className) {
    const cell = document.createElement('td');
    if (className) cell.className = className;
    cell.textContent = value;
    return cell;
  }

  function renderProducts() {
    const body = $('#product-table-body');
    body.replaceChildren();
    products.forEach(product => {
      const row = document.createElement('tr');
      const productCell = document.createElement('td');
      const name = document.createElement('span');
      name.className = 'admin-product-name';
      name.textContent = product.name;
      const sku = document.createElement('span');
      sku.className = 'admin-product-sku';
      sku.textContent = product.sku;
      productCell.append(name, sku);
      row.append(productCell);
      row.append(textCell(product.category));
      row.append(textCell(money(product.price)));
      row.append(textCell(String(product.stock)));
      const statusCell = document.createElement('td');
      const status = document.createElement('span');
      status.className = 'admin-status ' + (product.isActive ? 'active' : 'inactive');
      status.textContent = product.isActive ? 'Active' : 'Hidden';
      statusCell.append(status);
      row.append(statusCell);
      const actions = document.createElement('td');
      const actionGroup = document.createElement('div');
      actionGroup.className = 'admin-actions';
      const edit = document.createElement('button');
      edit.className = 'admin-secondary';
      edit.type = 'button';
      edit.dataset.action = 'edit';
      edit.dataset.id = product.id;
      edit.textContent = 'Edit';
      const toggle = document.createElement('button');
      toggle.className = 'admin-secondary';
      toggle.type = 'button';
      toggle.dataset.action = 'toggle';
      toggle.dataset.id = product.id;
      toggle.textContent = product.isActive ? 'Hide' : 'Publish';
      actionGroup.append(edit, toggle);
      actions.append(actionGroup);
      row.append(actions);
      body.append(row);
    });
    if (!products.length) {
      const row = document.createElement('tr');
      const empty = document.createElement('td');
      empty.className = 'admin-empty';
      empty.colSpan = 6;
      empty.textContent = 'No products found.';
      row.append(empty);
      body.append(row);
    }
    $('#catalog-summary').textContent = products.length + ' products · ' + products.filter(product => product.isActive).length + ' active';
  }

  async function loadProducts() {
    const data = await request('/products');
    products = data.products;
    renderProducts();
    setMessage('#list-message', 'Catalog refreshed.');
  }

  function resetProductForm() {
    $('#product-form').reset();
    $('#product-id').value = '';
    $('#product-form-title').textContent = 'Add a product';
    $('#save-product').textContent = 'Add product';
    $('#cancel-edit').hidden = true;
    setMessage('#form-message', '');
  }

  function editProduct(product) {
    $('#product-id').value = product.id;
    $('#product-name').value = product.name;
    $('#product-sku').value = product.sku;
    $('#product-category').value = product.category;
    $('#product-brand').value = product.brand;
    $('#product-price').value = product.price.toFixed(2);
    $('#product-stock').value = String(product.stock);
    $('#product-tag').value = product.tag;
    $('#product-image').value = product.image;
    $('#product-form-title').textContent = 'Edit product';
    $('#save-product').textContent = 'Save changes';
    $('#cancel-edit').hidden = false;
    setMessage('#form-message', 'Editing ' + product.name + '.');
    $('#product-form-title').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  $('#admin-login-form').addEventListener('submit', async event => {
    event.preventDefault();
    adminKey = $('#admin-key').value.trim();
    setMessage('#login-message', 'Checking admin access…');
    try {
      await loadProducts();
      $('#admin-login-panel').hidden = true;
      $('#admin-workspace').hidden = false;
      $('#admin-key').value = '';
    } catch (error) {
      adminKey = '';
      setMessage('#login-message', error.message, true);
    }
  });

  $('#product-form').addEventListener('submit', async event => {
    event.preventDefault();
    const productId = $('#product-id').value;
    const product = {
      sku: $('#product-sku').value.trim(),
      name: $('#product-name').value.trim(),
      category: $('#product-category').value,
      brand: $('#product-brand').value.trim(),
      price: Number($('#product-price').value),
      stock: Number($('#product-stock').value),
      tag: $('#product-tag').value.trim(),
      imageKey: $('#product-image').value.trim()
    };
    const saveButton = $('#save-product');
    saveButton.disabled = true;
    try {
      await request(productId ? '/products/' + encodeURIComponent(productId) : '/products', {
        method: productId ? 'PUT' : 'POST',
        body: JSON.stringify(product)
      });
      resetProductForm();
      setMessage('#form-message', productId ? 'Product updated.' : 'Product added.');
      await loadProducts();
    } catch (error) {
      setMessage('#form-message', error.message, true);
    } finally {
      saveButton.disabled = false;
    }
  });

  $('#product-table-body').addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const product = products.find(item => item.id === button.dataset.id);
    if (!product) return;
    if (button.dataset.action === 'edit') return editProduct(product);
    button.disabled = true;
    try {
      await request('/products/' + encodeURIComponent(product.id) + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !product.isActive })
      });
      await loadProducts();
    } catch (error) {
      setMessage('#list-message', error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  $('#cancel-edit').addEventListener('click', resetProductForm);
  $('#refresh-products').addEventListener('click', async () => {
    try { await loadProducts(); }
    catch (error) { setMessage('#list-message', error.message, true); }
  });
  $('#admin-lock').addEventListener('click', () => {
    adminKey = '';
    products = [];
    $('#admin-workspace').hidden = true;
    $('#admin-login-panel').hidden = false;
    $('#product-table-body').replaceChildren();
    resetProductForm();
    setMessage('#login-message', 'Signed out.');
  });
})();
