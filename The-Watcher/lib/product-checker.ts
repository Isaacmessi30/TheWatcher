import type { WatchlistItem } from "./types";

export interface ProductSnapshot { price: number; inStock: boolean; availableSizes: string[]; }
export interface TriggeredAlert { itemId: string; title: string; body: string; type: "target-price" | "price-drop" | "restock" | "size-restock"; }

export function compareProduct(item: WatchlistItem, next: ProductSnapshot): TriggeredAlert[] {
  const alerts: TriggeredAlert[] = [];
  if (item.targetPrice && next.price <= item.targetPrice && item.currentPrice > item.targetPrice) {
    alerts.push({ itemId: item.id, title: "Target price reached", body: `${item.productTitle} is now ${next.price} kr`, type: "target-price" });
  } else if (item.notifyOnAnyPriceDrop && next.price < item.currentPrice) {
    alerts.push({ itemId: item.id, title: "Price drop", body: `${item.productTitle} is now ${next.price} kr`, type: "price-drop" });
  }
  if (item.notifyBackInStock && item.currentStockStatus === "out-of-stock" && next.inStock) {
    alerts.push({ itemId: item.id, title: "Back in stock", body: `${item.productTitle} is available again`, type: "restock" });
  }
  if (item.wantedSize && next.availableSizes.includes(item.wantedSize)) {
    alerts.push({ itemId: item.id, title: `Size ${item.wantedSize} is back`, body: `${item.productTitle} is available in your size`, type: "size-restock" });
  }
  return alerts;
}

export interface ProductParser {
  supports(url: URL): boolean;
  fetch(url: URL): Promise<ProductSnapshot>;
}

// Store-specific parsers can be registered here. Production fetchers should respect robots.txt,
// cache responses, identify themselves, and use the configured account check interval.
export class ProductChecker {
  constructor(private readonly parsers: ProductParser[]) {}
  async check(item: WatchlistItem) {
    const url = new URL(item.productUrl);
    const parser = this.parsers.find((candidate) => candidate.supports(url));
    if (!parser) throw new Error(`No product parser registered for ${url.hostname}`);
    const snapshot = await parser.fetch(url);
    return { snapshot, alerts: compareProduct(item, snapshot) };
  }
}
