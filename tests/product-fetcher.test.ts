import assert from "node:assert/strict";
import test from "node:test";
import { extractProductInfo, fetchProductInfo, ProductFetchError } from "../lib/product-fetcher";

test("extracts standard JSON-LD product data", () => {
  const html = `
    <html><head>
      <meta property="og:site_name" content="Example Store">
      <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "Product",
          "name": "Summer Linen Shirt",
          "brand": { "@type": "Brand", "name": "North Coast" },
          "image": ["/shirt.webp"],
          "description": "A light linen shirt.",
          "size": ["S", "M", "L"],
          "offers": {
            "@type": "Offer",
            "price": "1399.00",
            "priceCurrency": "SEK",
            "availability": "https://schema.org/InStock"
          }
        }
      </script>
    </head><body><h1>Fallback title</h1></body></html>`;

  const result = extractProductInfo(html, new URL("https://shop.example/products/shirt"));
  assert.equal(result.title, "Summer Linen Shirt");
  assert.equal(result.brand, "North Coast");
  assert.equal(result.numericPrice, 1399);
  assert.equal(result.currency, "SEK");
  assert.equal(result.stock, "In stock");
  assert.deepEqual(result.sizes, ["S", "M", "L"]);
  assert.equal(result.image, "https://shop.example/shirt.webp");
});

test("extracts Boozt-style embedded application data", () => {
  const html = `
    <html><head>
      <script type="application/json">
        {
          "product": {
            "brandName": "Boozt Brand",
            "current": {
              "productName": "Boozt Test Jacket",
              "mdvPrice": "899,00",
              "basePrice": "1199,00",
              "thumbnail": "https://cdn.example/jacket.webp"
            },
            "variants": [
              { "sizeName": "38", "inStock": true },
              { "sizeName": "40", "inStock": false }
            ]
          }
        }
      </script>
    </head><body><span>In stock</span></body></html>`;

  const result = extractProductInfo(html, new URL("https://www.boozt.example/jacket"));
  assert.equal(result.title, "Boozt Test Jacket");
  assert.equal(result.brand, "Boozt Brand");
  assert.equal(result.numericPrice, 899);
  assert.equal(result.numericOldPrice, 1199);
  assert.deepEqual(result.sizes, ["38", "40"]);
});

test("normalizes Boozt comparison-price minor units", () => {
  const html = `
    <html><head><script type="application/json">
      {"product":{"current":{"productName":"Glasses","mdvPrice":1299,"basePrice":1299000}}}
    </script></head><body><span>In stock</span></body></html>`;

  const result = extractProductInfo(html, new URL("https://www.boozt.example/glasses"));
  assert.equal(result.numericPrice, 1299);
  assert.equal(result.numericOldPrice, null);
  assert.equal(result.oldPrice, null);
});

test("extracts Shopify product JSON", () => {
  const html = `
    <html><head><script type="application/json" id="ProductJson-template">
      {
        "title": "Shopify Hoodie",
        "vendor": "Shopify Brand",
        "featured_image": "//cdn.example/hoodie.webp",
        "options": ["Size", "Color"],
        "variants": [
          { "available": false, "price": 79900, "compare_at_price": 99900, "option1": "S", "option2": "Black" },
          { "available": true, "price": 74900, "compare_at_price": 99900, "option1": "M", "option2": "Black" }
        ]
      }
    </script></head><body></body></html>`;

  const result = extractProductInfo(html, new URL("https://shopify.example/products/hoodie"));
  assert.equal(result.title, "Shopify Hoodie");
  assert.equal(result.brand, "Shopify Brand");
  assert.equal(result.numericPrice, 749);
  assert.equal(result.numericOldPrice, 999);
  assert.equal(result.stock, "In stock");
  assert.deepEqual(result.sizes, ["S", "M"]);
  assert.equal(result.image, "https://cdn.example/hoodie.webp");
});

test("extracts WooCommerce variation data", () => {
  const html = `
    <html><head><script type="application/json">
      {
        "product_variations": [
          {
            "display_price": "59.99",
            "display_regular_price": "79.99",
            "is_in_stock": true,
            "attributes": { "attribute_pa_size": "EU 42" },
            "image": { "src": "/shoe.webp" }
          }
        ]
      }
    </script></head><body>
      <h1>Woo Shoe</h1>
      <meta property="og:site_name" content="Woo Store">
      <select name="attribute_pa_size"><option>EU 42</option><option>EU 43</option></select>
    </body></html>`;

  const result = extractProductInfo(html, new URL("https://woo.example/product/shoe"));
  assert.equal(result.title, "Woo Shoe");
  assert.equal(result.store, "Woo Store");
  assert.equal(result.numericPrice, 59.99);
  assert.equal(result.numericOldPrice, 79.99);
  assert.equal(result.stock, "In stock");
  assert.deepEqual(result.sizes, ["EU 42", "EU 43"]);
  assert.equal(result.image, "https://woo.example/shoe.webp");
});

test("extracts Magento option price data", () => {
  const html = `
    <html><head><script type="application/json">
      {
        "spConfig": {
          "currencyCode": "SEK",
          "attributes": {
            "size": { "options": [{ "label": "L" }, { "label": "XL" }] }
          },
          "optionPrices": {
            "10": { "finalPrice": { "amount": 499 }, "oldPrice": { "amount": 699 } },
            "11": { "finalPrice": { "amount": 549 }, "oldPrice": { "amount": 699 } }
          }
        }
      }
    </script></head><body><h1>Magento Coat</h1><span>In stock</span></body></html>`;

  const result = extractProductInfo(html, new URL("https://magento.example/coat"));
  assert.equal(result.title, "Magento Coat");
  assert.equal(result.numericPrice, 499);
  assert.equal(result.numericOldPrice, 699);
  assert.equal(result.currency, "SEK");
  assert.deepEqual(result.sizes, ["L", "XL"]);
});

test("extracts generic Next.js page props product state", () => {
  const html = `
    <html><head><script id="__NEXT_DATA__" type="application/json">
      {
        "props": {
          "pageProps": {
            "product": {
              "name": "Next Sneaker",
              "brandName": "Next Brand",
              "sellingPrice": "1200 kr",
              "listPrice": "1500 kr",
              "currencyCode": "SEK",
              "inStock": true,
              "images": [{ "url": "/next.webp" }],
              "variants": [{ "sizeLabel": "40" }, { "sizeLabel": "41" }]
            }
          }
        }
      }
    </script></head><body></body></html>`;

  const result = extractProductInfo(html, new URL("https://next.example/products/sneaker"));
  assert.equal(result.title, "Next Sneaker");
  assert.equal(result.brand, "Next Brand");
  assert.equal(result.numericPrice, 1200);
  assert.equal(result.numericOldPrice, 1500);
  assert.equal(result.stock, "In stock");
  assert.deepEqual(result.sizes, ["40", "41"]);
  assert.equal(result.image, "https://next.example/next.webp");
});

test("falls back when a public product request times out", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  };

  try {
    const result = await fetchProductInfo("https://1.1.1.1/products/quarter-zip-pullover");
    assert.equal(result.isFallback, true);
    assert.equal(result.title, "Quarter Zip Pullover");
    assert.equal(result.store, "1.1.1.1");
    assert.equal(result.stock, "Unknown");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("falls back when a response stream fails with a nested network cause", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        start(controller) {
          const socketError = Object.assign(new Error("socket closed"), { code: "ECONNRESET" });
          controller.error(new Error("body stream failed", { cause: socketError }));
        },
      }),
      { headers: { "content-type": "text/html" } }
    );

  try {
    const result = await fetchProductInfo("https://1.1.1.1/products/stream-failure-shirt");
    assert.equal(result.isFallback, true);
    assert.equal(result.title, "Stream Failure Shirt");
    assert.equal(result.store, "1.1.1.1");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("falls back when DNS lookup fails for a public hostname", async () => {
  const result = await fetchProductInfo("https://definitely-not-real-product-host.invalid/products/missing-shirt");
  assert.equal(result.isFallback, true);
  assert.equal(result.title, "Missing Shirt");
  assert.equal(result.store, "definitely-not-real-product-host.invalid");
});

test("fallback title handles malformed encoded paths", async () => {
  const result = await fetchProductInfo("https://definitely-not-real-product-host.invalid/products/bad%path");
  assert.equal(result.isFallback, true);
  assert.equal(result.title, "Bad%path");
});

test("rejects private-network product URLs", async () => {
  await assert.rejects(
    () => fetchProductInfo("http://127.0.0.1:3000/private-product"),
    (error: unknown) => error instanceof ProductFetchError && error.status === 400
  );
});
