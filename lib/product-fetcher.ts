import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { load, type CheerioAPI } from "cheerio";

const MAX_REDIRECTS = 4;
const MAX_HTML_BYTES = 2_500_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_JSON_NODES = 25_000;

export interface ProductInfoResult {
  url: string;
  title: string;
  brand: string | null;
  store: string;
  price: string | null;
  numericPrice: number | null;
  oldPrice: string | null;
  numericOldPrice: number | null;
  currency: string | null;
  image: string | null;
  images: string[];
  stock: "In stock" | "Out of stock" | "Unknown";
  sizes: string[];
  description: string | null;
  isFallback?: boolean;
}

export class ProductFetchError extends Error {
  constructor(message: string, public readonly status = 422) {
    super(message);
    this.name = "ProductFetchError";
  }
}

function isBlockedIpv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isBlockedIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isBlockedIpv4(address);
  if (version !== 6) return true;

  const normalized = address.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (/^fe[89ab]/.test(normalized)) return true;

  const mapped = normalized.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  return mapped ? isBlockedIpv4(mapped) : false;
}

async function assertPublicUrl(url: URL): Promise<void> {
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ProductFetchError("Only public HTTP and HTTPS product links are supported", 400);
  }
  if (url.username || url.password) {
    throw new ProductFetchError("Product links cannot contain credentials", 400);
  }

  const hostname = url.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname === "metadata.google.internal"
  ) {
    throw new ProductFetchError("Private network addresses are not allowed", 400);
  }

  const directIp = isIP(hostname) ? [hostname] : [];
  const addresses = directIp.length
    ? directIp
    : (await lookup(hostname, { all: true, verbatim: true })).map((entry) => entry.address);

  if (addresses.length === 0 || addresses.some(isBlockedIp)) {
    throw new ProductFetchError("Private network addresses are not allowed", 400);
  }
}

async function readLimitedText(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > MAX_HTML_BYTES) {
    throw new ProductFetchError("The product page is too large to read");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_HTML_BYTES) {
      await reader.cancel();
      throw new ProductFetchError("The product page is too large to read");
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

async function fetchHtml(initialUrl: URL): Promise<{ html: string; finalUrl: URL }> {
  let currentUrl = initialUrl;

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    await assertPublicUrl(currentUrl);

    let response: Response;
    try {
      response = await fetch(currentUrl, {
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36 TheWatcher/1.0",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.7",
          "Accept-Language": "en-US,en;q=0.9,sv;q=0.7",
          "Cache-Control": "no-cache",
        },
      });
    } catch {
      throw new ProductFetchError("The store did not respond in time");
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirect === MAX_REDIRECTS) {
        throw new ProductFetchError("The product link redirected too many times");
      }
      currentUrl = new URL(location, currentUrl);
      continue;
    }

    if (!response.ok) {
      throw new ProductFetchError(
        `The store returned HTTP ${response.status}`
      );
    }

    const contentType = response.headers.get("content-type")?.toLowerCase() || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new ProductFetchError("This link does not point to a readable product page");
    }

    return { html: await readLimitedText(response), finalUrl: currentUrl };
  }

  throw new ProductFetchError("The product link could not be loaded");
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned || null;
}

function parseMoney(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = cleanText(value);
  if (!text) return null;

  let numeric = text.replace(/[^0-9.,-]/g, "");
  if (!numeric || numeric === "-") return null;
  const comma = numeric.lastIndexOf(",");
  const dot = numeric.lastIndexOf(".");

  if (comma >= 0 && dot >= 0) {
    numeric = comma > dot
      ? numeric.replace(/\./g, "").replace(",", ".")
      : numeric.replace(/,/g, "");
  } else if (comma >= 0) {
    const decimals = numeric.length - comma - 1;
    numeric = decimals === 2 ? numeric.replace(",", ".") : numeric.replace(/,/g, "");
  } else if (dot >= 0) {
    const decimals = numeric.length - dot - 1;
    if (decimals !== 2) numeric = numeric.replace(/\./g, "");
  }

  const parsed = Number(numeric);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function normalizeCurrency(value: unknown): string | null {
  const text = cleanText(value)?.toUpperCase();
  if (!text) return null;
  const known = text.match(/\b(SEK|EUR|USD|GBP|NOK|DKK|CHF|CAD|AUD)\b/)?.[1];
  if (known) return known;
  if (text.includes("KR")) return "SEK";
  if (text.includes("€")) return "EUR";
  if (text.includes("£")) return "GBP";
  if (text.includes("$")) return "USD";
  return text.length <= 5 ? text : null;
}

function formatPrice(value: number | null, currency: string | null): string | null {
  if (value === null) return null;
  const formatted = new Intl.NumberFormat("sv-SE", {
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
  return currency ? `${formatted} ${currency}` : formatted;
}

function titleFromUrl(url: URL): string {
  const rawSegment = url.pathname.split("/").filter(Boolean).pop() || "";
  let decodedSegment = rawSegment;
  try {
    decodedSegment = decodeURIComponent(rawSegment);
  } catch {
    decodedSegment = rawSegment;
  }

  const segment = decodedSegment
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!segment) return "Product";
  return segment
    .split(" ")
    .map((word) => word ? `${word[0].toUpperCase()}${word.slice(1)}` : word)
    .join(" ");
}

function fallbackProductInfo(url: URL): ProductInfoResult {
  return {
    url: url.toString(),
    title: titleFromUrl(url),
    brand: null,
    store: url.hostname.replace(/^www\./, ""),
    price: null,
    numericPrice: null,
    oldPrice: null,
    numericOldPrice: null,
    currency: null,
    image: null,
    images: [],
    stock: "Unknown",
    sizes: [],
    description: null,
    isFallback: true,
  };
}

function canUseFallback(error: unknown): boolean {
  if (error instanceof ProductFetchError) return error.status !== 400;
  if (!(error instanceof Error)) return false;

  const name = error.name.toLowerCase();
  const message = error.message.toLowerCase();
  const code = (error as Error & { code?: unknown }).code;
  const codeText = typeof code === "string" ? code.toLowerCase() : "";
  const cause = (error as Error & { cause?: unknown }).cause;
  return (
    name.includes("timeout") ||
    name.includes("abort") ||
    name.includes("fetch") ||
    message.includes("timeout") ||
    message.includes("aborted") ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("dns") ||
    codeText === "enotfound" ||
    codeText === "eai_again" ||
    codeText === "econnreset" ||
    codeText === "econnrefused" ||
    codeText === "etimedout" ||
    codeText === "und_err_connect_timeout" ||
    codeText === "und_err_headers_timeout" ||
    codeText === "und_err_body_timeout" ||
    code === 20 ||
    code === 23 ||
    canUseFallback(cause)
  );
}

function normalizeOldPrice(value: number | null, currentPrice: number | null): number | null {
  if (value === null) return null;
  if (currentPrice === null) return value;

  let normalized = value;
  if (normalized > currentPrice * 20) {
    const scaled = [normalized / 100, normalized / 1000]
      .filter((candidate) => candidate >= currentPrice && candidate <= currentPrice * 10)
      .sort((left, right) => Math.abs(left - currentPrice) - Math.abs(right - currentPrice));
    if (scaled[0] !== undefined) normalized = scaled[0];
  }

  return normalized > currentPrice ? normalized : null;
}

function firstMeta($: CheerioAPI, names: string[]): string | null {
  for (const name of names) {
    const value = $(`meta[property="${name}"], meta[name="${name}"]`).first().attr("content");
    const cleaned = cleanText(value);
    if (cleaned) return cleaned;
  }
  return null;
}

function firstText($: CheerioAPI, selectors: string[]): string | null {
  for (const selector of selectors) {
    const value = cleanText($(selector).first().text());
    if (value) return value;
  }
  return null;
}

function resolveImage(value: unknown, baseUrl: URL): string | null {
  const text = cleanText(value);
  if (!text || text.startsWith("data:")) return null;
  try {
    const url = new URL(text, baseUrl);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function typeIncludesProduct(value: unknown): boolean {
  if (typeof value === "string") return value.toLowerCase() === "product";
  return Array.isArray(value) && value.some(typeIncludesProduct);
}

function findProductJson(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 14 || !value) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findProductJson(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== "object") return null;

  const object = value as Record<string, unknown>;
  if (typeIncludesProduct(object["@type"])) return object;
  for (const nested of Object.values(object)) {
    const found = findProductJson(nested, depth + 1);
    if (found) return found;
  }
  return null;
}

function parseJsonScripts($: CheerioAPI): unknown[] {
  const payloads: unknown[] = [];
  $('script[type="application/ld+json"], script[type="application/json"], script#__NEXT_DATA__').each((_, element) => {
    const text = $(element).text().trim();
    if (!text || text.length > MAX_HTML_BYTES) return;
    try {
      payloads.push(JSON.parse(text));
    } catch {
      // Stores occasionally include non-JSON script content in these elements.
    }
  });
  return payloads;
}

function offerFields(offers: unknown): { price: number | null; oldPrice: number | null; currency: string | null; availability: string | null } {
  const offer = Array.isArray(offers) ? offers.find((item) => item && typeof item === "object") : offers;
  if (!offer || typeof offer !== "object") {
    return { price: null, oldPrice: null, currency: null, availability: null };
  }
  const data = offer as Record<string, unknown>;
  const specification = data.priceSpecification && typeof data.priceSpecification === "object"
    ? data.priceSpecification as Record<string, unknown>
    : null;
  return {
    price: parseMoney(data.price ?? data.lowPrice ?? specification?.price),
    oldPrice: parseMoney(data.highPrice),
    currency: normalizeCurrency(data.priceCurrency ?? specification?.priceCurrency),
    availability: cleanText(data.availability),
  };
}

interface EmbeddedFields {
  title: string | null;
  brand: string | null;
  price: number | null;
  oldPrice: number | null;
  currency: string | null;
  image: string | null;
  availability: string | null;
  sizes: Set<string>;
}

function assignField(target: EmbeddedFields, key: keyof Omit<EmbeddedFields, "sizes">, value: string | number | null) {
  if (target[key] === null && value !== null) {
    (target[key] as string | number | null) = value;
  }
}

function parseMaybeMinorUnits(value: unknown): number | null {
  const parsed = parseMoney(value);
  if (parsed === null) return null;
  if (typeof value === "number" && Number.isInteger(value) && parsed >= 10000) return parsed / 100;
  if (typeof value === "string" && /^\d{5,}$/.test(value.trim())) return parsed / 100;
  return parsed;
}

function objectValue(object: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (object[key] !== undefined && object[key] !== null) return object[key];
  }
  return null;
}

function extractImageFromValue(value: unknown, baseUrl: URL): string | null {
  const direct = resolveImage(value, baseUrl);
  if (direct) return direct;
  if (Array.isArray(value)) {
    for (const item of value) {
      const image = extractImageFromValue(item, baseUrl);
      if (image) return image;
    }
  }
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return extractImageFromValue(object.src ?? object.url ?? object.image ?? object.originalSrc, baseUrl);
  }
  return null;
}

function availabilityFromValue(value: unknown): string | null {
  if (typeof value === "boolean") return value ? "InStock" : "OutOfStock";
  if (typeof value === "number") return value > 0 ? "InStock" : "OutOfStock";
  return cleanText(value);
}

function addSizesFromValue(sizes: Set<string>, value: unknown) {
  if (Array.isArray(value)) {
    for (const item of value) addSizesFromValue(sizes, item);
    return;
  }
  if (!value || typeof value !== "object") {
    const cleaned = cleanText(value);
    if (cleaned && cleaned.length <= 24 && !/choose|select|size/i.test(cleaned)) sizes.add(cleaned);
    return;
  }

  const object = value as Record<string, unknown>;
  const candidate = cleanText(object.sizeName ?? object.sizeLabel ?? object.size_label ?? object.sizeText ?? object.sizeValue ?? object.label ?? object.text ?? object.name ?? object.value);
  if (candidate && candidate.length <= 24 && !/choose|select|size/i.test(candidate)) sizes.add(candidate);

  const optionName = cleanText(object.name ?? object.label ?? object.code ?? object.attribute_code);
  if (optionName && /size|storlek|größe|taille|talla/i.test(optionName)) {
    addSizesFromValue(sizes, object.values ?? object.options);
  } else if (object.options || object.values) {
    addSizesFromValue(sizes, object.options ?? object.values);
  }
}

function mergeShopifyFields(result: EmbeddedFields, object: Record<string, unknown>, baseUrl: URL) {
  const variants = Array.isArray(object.variants) ? object.variants.filter((item) => item && typeof item === "object") as Record<string, unknown>[] : [];
  const looksLikeShopify =
    "vendor" in object ||
    "compare_at_price" in object ||
    "featured_image" in object ||
    variants.some((variant) => "option1" in variant || "compare_at_price" in variant);
  if (!looksLikeShopify) return;

  assignField(result, "title", cleanText(object.title));
  assignField(result, "brand", cleanText(object.vendor));
  assignField(result, "image", extractImageFromValue(object.featured_image ?? object.images ?? object.image, baseUrl));
  assignField(result, "currency", normalizeCurrency(object.currency));

  const availableVariant = variants.find((variant) => variant.available === true) || variants[0];
  assignField(result, "price", parseMaybeMinorUnits(availableVariant?.price ?? object.price));
  assignField(result, "oldPrice", parseMaybeMinorUnits(availableVariant?.compare_at_price ?? object.compare_at_price));
  assignField(result, "availability", availabilityFromValue(availableVariant?.available ?? object.available));

  const sizeOptions = Array.isArray(object.options)
    ? object.options.filter((item) => typeof item === "string" && /size|storlek|größe|taille|talla/i.test(item))
    : [];
  for (const variant of variants) {
    for (let index = 1; index <= 3; index += 1) {
      if (sizeOptions.length && !sizeOptions[index - 1]) continue;
      addSizesFromValue(result.sizes, variant[`option${index}`]);
    }
  }
}

function mergeWooCommerceFields(result: EmbeddedFields, object: Record<string, unknown>, baseUrl: URL) {
  const variations = Array.isArray(object.variations)
    ? object.variations
    : Array.isArray(object.product_variations)
      ? object.product_variations
      : null;
  const looksLikeWoo =
    "display_price" in object ||
    "display_regular_price" in object ||
    "is_in_stock" in object ||
    variations !== null;
  if (!looksLikeWoo) return;

  assignField(result, "title", cleanText(object.name ?? object.title));
  assignField(result, "brand", cleanText(object.brand));
  assignField(result, "image", extractImageFromValue(object.image ?? object.image_src ?? object.images, baseUrl));
  assignField(result, "price", parseMoney(object.display_price ?? object.price ?? object.price_html));
  assignField(result, "oldPrice", parseMoney(object.display_regular_price ?? object.regular_price));
  assignField(result, "availability", availabilityFromValue(object.is_in_stock ?? object.availability_html ?? object.stock_status));

  addSizesFromValue(result.sizes, object.attributes);
  if (Array.isArray(variations)) {
    for (const variation of variations) {
      if (!variation || typeof variation !== "object") continue;
      const variant = variation as Record<string, unknown>;
      assignField(result, "price", parseMoney(variant.display_price ?? variant.price));
      assignField(result, "oldPrice", parseMoney(variant.display_regular_price ?? variant.regular_price));
      assignField(result, "availability", availabilityFromValue(variant.is_in_stock ?? variant.stock_status));
      addSizesFromValue(result.sizes, Object.values(variant.attributes || {}));
    }
  }
}

function mergeMagentoFields(result: EmbeddedFields, object: Record<string, unknown>, baseUrl: URL) {
  const optionPrices = object.optionPrices && typeof object.optionPrices === "object"
    ? Object.values(object.optionPrices as Record<string, unknown>).filter((item) => item && typeof item === "object") as Record<string, unknown>[]
    : [];
  const looksLikeMagento =
    "spConfig" in object ||
    "optionPrices" in object ||
    "jsonConfig" in object ||
    optionPrices.length > 0;
  if (!looksLikeMagento) return;

  const prices = optionPrices
    .map((priceObject) => {
      const finalPrice = priceObject.finalPrice && typeof priceObject.finalPrice === "object"
        ? (priceObject.finalPrice as Record<string, unknown>).amount
        : null;
      const oldPrice = priceObject.oldPrice && typeof priceObject.oldPrice === "object"
        ? (priceObject.oldPrice as Record<string, unknown>).amount
        : null;
      return { finalPrice: parseMoney(finalPrice), oldPrice: parseMoney(oldPrice) };
    })
    .filter((price) => price.finalPrice !== null);

  const lowest = prices.sort((left, right) => (left.finalPrice || 0) - (right.finalPrice || 0))[0];
  assignField(result, "price", lowest?.finalPrice ?? parseMoney(object.price));
  assignField(result, "oldPrice", lowest?.oldPrice ?? null);
  assignField(result, "currency", normalizeCurrency(object.currencyCode ?? object.currency));
  assignField(result, "image", extractImageFromValue(object.images ?? object.mediaGallery, baseUrl));

  if (object.attributes && typeof object.attributes === "object") {
    for (const attribute of Object.values(object.attributes as Record<string, unknown>)) {
      addSizesFromValue(result.sizes, attribute);
    }
  }
}

function extractEmbeddedFields(payloads: unknown[], baseUrl: URL): EmbeddedFields {
  const result: EmbeddedFields = {
    title: null,
    brand: null,
    price: null,
    oldPrice: null,
    currency: null,
    image: null,
    availability: null,
    sizes: new Set(),
  };
  const queue: Array<{ value: unknown; key: string }> = payloads.map((value) => ({ value, key: "root" }));
  let visited = 0;

  while (queue.length && visited < MAX_JSON_NODES) {
    const { value, key } = queue.shift()!;
    visited += 1;
    if (!value || typeof value !== "object") continue;
    if (Array.isArray(value)) {
      for (const item of value) queue.push({ value: item, key });
      continue;
    }

    const object = value as Record<string, unknown>;
    mergeShopifyFields(result, object, baseUrl);
    mergeWooCommerceFields(result, object, baseUrl);
    mergeMagentoFields(result, object, baseUrl);

    const productContext = /product|current|variant|sku|ean/i.test(key) || [
      "productName", "product_name", "mdvPrice", "actualPrice", "actual_price", "basePrice", "base_price",
      "salePrice", "regularPrice", "sellingPrice", "finalPrice", "compareAtPrice", "available",
    ].some((candidate) => candidate in object);

    if (productContext) {
      assignField(result, "title", cleanText(objectValue(object, ["productName", "product_name", "title", "name"])));
      assignField(result, "brand", cleanText(object.brandName ?? object.brand_name ?? (typeof object.brand === "string" ? object.brand : null)));
      assignField(result, "price", parseMoney(objectValue(object, ["mdvPrice", "actualPrice", "actual_price", "currentPrice", "salePrice", "sellingPrice", "finalPrice", "price", "amount"])));
      assignField(result, "oldPrice", parseMoney(objectValue(object, ["basePrice", "base_price", "regularPrice", "compareAtPrice", "originalPrice", "oldPrice", "listPrice", "wasPrice"])));
      assignField(result, "currency", normalizeCurrency(object.currency ?? object.priceCurrency ?? object.currencyCode));
      assignField(result, "image", extractImageFromValue(object.thumbnail ?? object.imageUrl ?? object.image_url ?? object.image ?? object.images ?? object.media, baseUrl));
      assignField(result, "availability", availabilityFromValue(object.availability ?? object.stockStatus ?? object.stock_status ?? object.available ?? object.inStock ?? object.in_stock ?? object.inventory_quantity));
    }

    addSizesFromValue(result.sizes, object.sizeName ?? object.sizeLabel ?? object.size_label ?? object.sizeText ?? object.sizeValue);

    for (const [nestedKey, nestedValue] of Object.entries(object)) {
      queue.push({ value: nestedValue, key: nestedKey });
    }
  }
  return result;
}

function extractSizes($: CheerioAPI, productJson: Record<string, unknown> | null, embedded: EmbeddedFields): string[] {
  const sizes = new Set<string>(embedded.sizes);
  const productSize = productJson?.size;
  const productSizes = Array.isArray(productSize) ? productSize : [productSize];
  for (const size of productSizes) {
    const cleaned = cleanText(size);
    if (cleaned && cleaned.length <= 24) sizes.add(cleaned);
  }

  $('select[name*="size" i] option, select[id*="size" i] option').each((_, element) => {
    if ($(element).attr("disabled") !== undefined) return;
    const value = cleanText($(element).attr("value") || $(element).text());
    if (value && value.length <= 24 && !/choose|select|size/i.test(value)) sizes.add(value);
  });
  $('select[name*="attribute_pa_size" i] option, select[name*="attribute_size" i] option, [data-size], [data-option-size], [data-testid*="size" i], button[aria-label*="size" i], button[class*="size" i], [class*="size-option" i]').each((_, element) => {
    if ($(element).attr("disabled") !== undefined || $(element).attr("aria-disabled") === "true") return;
    const value = cleanText(
      $(element).attr("data-size")
      || $(element).attr("data-option-size")
      || $(element).attr("aria-label")
      || $(element).attr("value")
      || $(element).text()
    );
    if (value && value.length <= 24) sizes.add(value);
  });

  return [...sizes].slice(0, 40);
}

function stockLabel(value: string | null, bodyText: string): ProductInfoResult["stock"] {
  const text = `${value || ""} ${bodyText}`.toLowerCase();
  if (/outofstock|out of stock|sold out|unavailable|slutsåld/.test(text)) return "Out of stock";
  if (/instock|in stock|available|i lager/.test(text)) return "In stock";
  return "Unknown";
}

export function extractProductInfo(html: string, finalUrl: URL): ProductInfoResult {
  const $ = load(html);
  const payloads = parseJsonScripts($);
  const productJson = payloads.map((payload) => findProductJson(payload)).find(Boolean) || null;
  const embedded = extractEmbeddedFields(payloads, finalUrl);
  const offers = offerFields(productJson?.offers);

  const brandObject = productJson?.brand;
  const jsonBrand = typeof brandObject === "string"
    ? brandObject
    : brandObject && typeof brandObject === "object"
      ? cleanText((brandObject as Record<string, unknown>).name)
      : null;

  const title = cleanText(productJson?.name)
    || embedded.title
    || firstMeta($, ["og:title", "twitter:title"])
    || firstText($, ["h1", "[itemprop='name']"]);

  if (!title) throw new ProductFetchError("No product information was found on this page");

  const rawPrice = offers.price
    ?? embedded.price
    ?? parseMoney(firstMeta($, ["product:price:amount", "og:price:amount", "twitter:data1"]))
    ?? parseMoney($("[itemprop='price']").first().attr("content"))
    ?? parseMoney(firstText($, ["[itemprop='price']", "[data-price]", ".product-price", ".sale-price", ".price"]));
  const currency = offers.currency
    || embedded.currency
    || normalizeCurrency(firstMeta($, ["product:price:currency", "og:price:currency"]))
    || normalizeCurrency($("[itemprop='priceCurrency']").first().attr("content"));
  const oldPrice = normalizeOldPrice(offers.oldPrice ?? embedded.oldPrice, rawPrice);

  const jsonImage = Array.isArray(productJson?.image) ? productJson?.image[0] : productJson?.image;
  const primaryImage = resolveImage(jsonImage, finalUrl)
    || embedded.image
    || resolveImage(firstMeta($, ["og:image", "twitter:image"]), finalUrl);
  const images = new Set<string>();
  if (primaryImage) images.add(primaryImage);
  if (Array.isArray(productJson?.image)) {
    for (const image of productJson.image) {
      const resolved = resolveImage(image, finalUrl);
      if (resolved) images.add(resolved);
    }
  }

  const availability = offers.availability
    || embedded.availability
    || firstMeta($, ["product:availability", "og:availability"])
    || cleanText($("[itemprop='availability']").first().attr("href") || $("[itemprop='availability']").first().attr("content"));
  const bodySample = $("body").text().replace(/\s+/g, " ").slice(0, 120_000);
  const siteName = firstMeta($, ["og:site_name"]);
  const store = siteName || finalUrl.hostname.replace(/^www\./, "");
  const description = cleanText(productJson?.description) || firstMeta($, ["og:description", "description"]);

  return {
    url: finalUrl.toString(),
    title,
    brand: jsonBrand || embedded.brand || firstMeta($, ["product:brand", "og:brand"]),
    store,
    price: formatPrice(rawPrice, currency),
    numericPrice: rawPrice,
    oldPrice: formatPrice(oldPrice, currency),
    numericOldPrice: oldPrice,
    currency,
    image: primaryImage,
    images: [...images].slice(0, 12),
    stock: stockLabel(availability, bodySample),
    sizes: extractSizes($, productJson, embedded),
    description,
  };
}

export async function fetchProductInfo(input: string): Promise<ProductInfoResult> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new ProductFetchError("Enter a valid product URL", 400);
  }

  try {
    const { html, finalUrl } = await fetchHtml(url);
    return extractProductInfo(html, finalUrl);
  } catch (error) {
    if (canUseFallback(error)) return fallbackProductInfo(url);
    throw error;
  }
}
