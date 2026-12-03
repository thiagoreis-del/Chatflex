import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api/client";

export type MarketplaceProduct = {
  id: number;
  name: string;
  sku?: string | null;
  price: string;
  promotionalPrice?: string | null;
  stock: number;
  status: string;
  images?: Array<Record<string, unknown>>;
  companyId: number;
};

export type MarketplaceListing = {
  id: number;
  title: string;
  price: string;
  status: string;
  publicationMode: string;
  externalListingUrl?: string | null;
  companyId: number;
};

type Page<T> = { records: T[]; count: number; limit: number; offset: number };

export const marketplaceProductsQuery = (companyId: string) =>
  queryOptions({
    queryKey: ["marketplace", "products", companyId],
    queryFn: () => apiRequest<Page<MarketplaceProduct>>("/marketplace/products?limit=100"),
    staleTime: 30_000,
  });

export const marketplaceListingsQuery = (companyId: string) =>
  queryOptions({
    queryKey: ["marketplace", "listings", companyId],
    queryFn: () => apiRequest<Page<MarketplaceListing>>("/marketplace/listings?limit=100"),
    staleTime: 30_000,
  });

export const createMarketplaceProduct = (body: {
  name: string;
  price: string;
  stock: number;
}) => apiRequest<MarketplaceProduct>("/marketplace/products", { method: "POST", body });

export const createMarketplaceListing = (body: {
  title: string;
  price: string;
  productId?: number;
}) => apiRequest<MarketplaceListing>("/marketplace/listings", { method: "POST", body });
