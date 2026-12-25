'use client';

import { AMENITY_LABELS, DHAKA_NEIGHBORHOODS } from '@/lib/formatting';
import type { PropertyQueryFilters } from '@/hooks/useProperties';

interface PropertyFiltersProps {
  filters: PropertyQueryFilters;
  onChange: (next: PropertyQueryFilters) => void;
  onReset: () => void;
}

const INPUT_CLASS =
  'w-full min-h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]';

export function PropertyFilters({ filters, onChange, onReset }: PropertyFiltersProps) {
  const toggleAmenity = (code: string) => {
    const current = filters.amenities ?? [];
    const next = current.includes(code) ? current.filter((a) => a !== code) : [...current, code];
    onChange({ ...filters, amenities: next, page: 1 });
  };

  const activeCount = [
    filters.q,
    filters.neighborhood,
    filters.propertyType,
    filters.furnishing,
    filters.minBedrooms !== undefined ? 1 : undefined,
    filters.minBathrooms !== undefined ? 1 : undefined,
    filters.maxTotalMonthlyCost !== undefined ? 1 : undefined,
    filters.maxMonthlyRent !== undefined ? 1 : undefined,
    filters.petsAllowed ? 1 : undefined,
    filters.status && filters.status !== 'AVAILABLE' ? 1 : undefined,
    ...(filters.amenities ?? []),
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Filter Residences</h2>
          {activeCount > 0 && (
            <span className="rounded-md bg-[var(--bg-teal-soft)] px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--accent-teal-strong)]">
              {activeCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReset}
          className="rw-built-underline text-xs font-medium text-[var(--accent-teal-strong)] cursor-pointer"
        >
          Reset all
        </button>
      </div>

      <div>
        <label htmlFor="filter-q" className="block text-xs font-medium text-[var(--text-secondary)]">
          Keyword search
        </label>
        <div className="rw-focus-line mt-1.5">
          <input
            id="filter-q"
            type="search"
            maxLength={120}
            value={filters.q ?? ''}
            onChange={(e) => onChange({ ...filters, q: e.target.value || undefined, page: 1 })}
            placeholder="Title, neighborhood, feature"
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="filter-neighborhood"
          className="block text-xs font-medium text-[var(--text-secondary)]"
        >
          Neighborhood
        </label>
        <div className="rw-focus-line mt-1.5">
          <select
            id="filter-neighborhood"
            value={filters.neighborhood ?? ''}
            onChange={(e) =>
              onChange({ ...filters, neighborhood: e.target.value || undefined, page: 1 })
            }
            className={INPUT_CLASS}
          >
            <option value="">All neighborhoods</option>
            {DHAKA_NEIGHBORHOODS.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div>
          <label
            htmlFor="filter-total-budget"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Max Total Monthly (BDT)
          </label>
          <div className="rw-focus-line mt-1.5">
            <input
              id="filter-total-budget"
              type="number"
              min={0}
              step={500}
              value={filters.maxTotalMonthlyCost ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  maxTotalMonthlyCost: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
              placeholder="e.g. 35000"
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">
            Base rent + service charge + est. utilities
          </p>
        </div>

        <div>
          <label
            htmlFor="filter-rent-only"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Max Base Rent Only (BDT)
          </label>
          <div className="rw-focus-line mt-1.5">
            <input
              id="filter-rent-only"
              type="number"
              min={0}
              step={500}
              value={filters.maxMonthlyRent ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  maxMonthlyRent: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
              placeholder="Optional rent cap"
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="filter-beds" className="block text-xs font-medium text-[var(--text-secondary)]">
            Min Beds
          </label>
          <div className="rw-focus-line mt-1.5">
            <select
              id="filter-beds"
              value={filters.minBedrooms ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  minBedrooms: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
              className={INPUT_CLASS}
            >
              <option value="">Any</option>
              <option value="0">Studio+</option>
              <option value="1">1+</option>
              <option value="2">2+</option>
              <option value="3">3+</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="filter-baths" className="block text-xs font-medium text-[var(--text-secondary)]">
            Min Baths
          </label>
          <div className="rw-focus-line mt-1.5">
            <select
              id="filter-baths"
              value={filters.minBathrooms ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  minBathrooms: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
              className={INPUT_CLASS}
            >
              <option value="">Any</option>
              <option value="1">1+</option>
              <option value="2">2+</option>
              <option value="3">3+</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="filter-type" className="block text-xs font-medium text-[var(--text-secondary)]">
            Type
          </label>
          <div className="rw-focus-line mt-1.5">
            <select
              id="filter-type"
              value={filters.propertyType ?? ''}
              onChange={(e) =>
                onChange({ ...filters, propertyType: e.target.value || undefined, page: 1 })
              }
              className={INPUT_CLASS}
            >
              <option value="">Any</option>
              <option value="APARTMENT">Apartment</option>
              <option value="STUDIO">Studio</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="filter-furnishing" className="block text-xs font-medium text-[var(--text-secondary)]">
            Furnishing
          </label>
          <div className="rw-focus-line mt-1.5">
            <select
              id="filter-furnishing"
              value={filters.furnishing ?? ''}
              onChange={(e) =>
                onChange({ ...filters, furnishing: e.target.value || undefined, page: 1 })
              }
              className={INPUT_CLASS}
            >
              <option value="">Any</option>
              <option value="UNFURNISHED">Unfurnished</option>
              <option value="SEMI_FURNISHED">Semi-furnished</option>
              <option value="FURNISHED">Furnished</option>
            </select>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="filter-status" className="block text-xs font-medium text-[var(--text-secondary)]">
          Availability Status
        </label>
        <div className="rw-focus-line mt-1.5">
          <select
            id="filter-status"
            value={filters.status ?? 'AVAILABLE'}
            onChange={(e) =>
              onChange({
                ...filters,
                status: e.target.value as 'AVAILABLE' | 'UNAVAILABLE' | 'ALL',
                page: 1,
              })
            }
            className={INPUT_CLASS}
          >
            <option value="AVAILABLE">Available</option>
            <option value="ALL">All Statuses</option>
            <option value="UNAVAILABLE">Unavailable</option>
          </select>
        </div>
      </div>

      <label className="flex min-h-10 items-center gap-2.5 text-sm font-medium text-[var(--text-primary)] cursor-pointer">
        <input
          type="checkbox"
          checked={filters.petsAllowed === true}
          onChange={(e) =>
            onChange({ ...filters, petsAllowed: e.target.checked ? true : undefined, page: 1 })
          }
          className="h-4 w-4 rounded accent-[var(--accent-btn)]"
        />
        <span>Pet-friendly only</span>
      </label>

      <fieldset>
        <legend className="text-xs font-medium text-[var(--text-secondary)]">Required Amenities</legend>
        <div className="mt-2 grid grid-cols-1 gap-1">
          {Object.entries(AMENITY_LABELS).map(([code, label]) => {
            const checked = (filters.amenities ?? []).includes(code);
            return (
              <label key={code} className="flex min-h-9 items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleAmenity(code)}
                  className="h-4 w-4 rounded accent-[var(--accent-btn)]"
                />
                <span>{label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="filter-sort" className="block text-xs font-medium text-[var(--text-secondary)]">
          Sort order
        </label>
        <div className="rw-focus-line mt-1.5">
          <select
            id="filter-sort"
            value={filters.sort ?? 'newest'}
            onChange={(e) => onChange({ ...filters, sort: e.target.value, page: 1 })}
            className={INPUT_CLASS}
          >
            <option value="newest">Newest listings</option>
            <option value="total_cost_asc">Lowest total monthly cost</option>
            <option value="rent_asc">Lowest base rent</option>
            <option value="area_desc">Largest size (sqft)</option>
            <option value="rating_desc">Highest rated</option>
          </select>
        </div>
      </div>
    </div>
  );
}
