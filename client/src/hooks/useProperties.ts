'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import type { PropertyDTO, RankingResult } from '@/lib/schemas';

export interface PropertyQueryFilters {
  q?: string;
  neighborhood?: string;
  propertyType?: string;
  furnishing?: string;
  minBedrooms?: number;
  minBathrooms?: number;
  maxTotalMonthlyCost?: number;
  maxMonthlyRent?: number;
  petsAllowed?: boolean;
  amenities?: string[];
  status?: 'AVAILABLE' | 'UNAVAILABLE' | 'ALL';
  sort?: string;
  page?: number;
  limit?: number;
}

export function buildPropertySearchParams(filters: PropertyQueryFilters): string {
  const sp = new URLSearchParams();
  if (filters.q) sp.set('q', filters.q);
  if (filters.neighborhood) sp.set('neighborhood', filters.neighborhood);
  if (filters.propertyType) sp.set('propertyType', filters.propertyType);
  if (filters.furnishing) sp.set('furnishing', filters.furnishing);
  if (filters.minBedrooms !== undefined) sp.set('minBedrooms', String(filters.minBedrooms));
  if (filters.minBathrooms !== undefined) sp.set('minBathrooms', String(filters.minBathrooms));
  if (filters.maxTotalMonthlyCost !== undefined) {
    sp.set('maxTotalMonthlyCost', String(filters.maxTotalMonthlyCost));
  }
  if (filters.maxMonthlyRent !== undefined) {
    sp.set('maxMonthlyRent', String(filters.maxMonthlyRent));
  }
  if (filters.petsAllowed !== undefined) sp.set('petsAllowed', String(filters.petsAllowed));
  if (filters.amenities && filters.amenities.length > 0) {
    sp.set('amenities', filters.amenities.join(','));
  }
  if (filters.status) sp.set('status', filters.status);
  if (filters.sort) sp.set('sort', filters.sort);
  sp.set('page', String(filters.page ?? 1));
  sp.set('limit', String(filters.limit ?? 12));
  return sp.toString();
}

export function useProperties(filters: PropertyQueryFilters) {
  const queryStr = buildPropertySearchParams(filters);
  return useQuery({
    queryKey: ['properties', queryStr],
    queryFn: () =>
      apiFetch<{
        data: PropertyDTO[];
        meta: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
          listingNotice: string;
        };
      }>(`/properties?${queryStr}`),
  });
}

export function usePropertyDetail(id: string) {
  return useQuery({
    queryKey: ['property', id],
    queryFn: () => apiFetch<{ data: PropertyDTO }>(`/properties/${id}`),
    enabled: Boolean(id),
  });
}

export function useCompareProperties(
  ids: string[],
  prefs: {
    maxTotalMonthlyCost?: number;
    targetAreaSqft?: number;
    neighborhood?: string;
    preferredFurnishing?: string;
    optionalAmenities?: string[];
  },
) {
  const sp = new URLSearchParams();
  if (ids.length >= 2) sp.set('ids', ids.join(','));
  if (prefs.maxTotalMonthlyCost !== undefined) {
    sp.set('maxTotalMonthlyCost', String(prefs.maxTotalMonthlyCost));
  }
  if (prefs.targetAreaSqft !== undefined) {
    sp.set('targetAreaSqft', String(prefs.targetAreaSqft));
  }
  if (prefs.neighborhood) sp.set('neighborhood', prefs.neighborhood);
  if (prefs.preferredFurnishing) sp.set('preferredFurnishing', prefs.preferredFurnishing);
  if (prefs.optionalAmenities && prefs.optionalAmenities.length > 0) {
    sp.set('optionalAmenities', prefs.optionalAmenities.join(','));
  }

  return useQuery({
    queryKey: ['compare', sp.toString()],
    queryFn: () =>
      apiFetch<{
        data: { properties: PropertyDTO[]; rankings: RankingResult[] };
        meta: { count: number; scoringNote: string };
      }>(`/properties/compare?${sp.toString()}`),
    enabled: ids.length >= 2 && ids.length <= 4,
  });
}
