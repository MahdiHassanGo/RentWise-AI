'use client';

import { AMENITY_LABELS, DHAKA_NEIGHBORHOODS } from '@/lib/formatting';
import type { PropertyQueryFilters } from '@/hooks/useProperties';

interface PropertyFiltersProps {
  filters: PropertyQueryFilters;
  onChange: (next: PropertyQueryFilters) => void;
  onReset: () => void;
}

export function PropertyFilters({ filters, onChange, onReset }: PropertyFiltersProps) {
  const toggleAmenity = (code: string) => {
    const current = filters.amenities ?? [];
    const next = current.includes(code) ? current.filter((a) => a !== code) : [...current, code];
    onChange({ ...filters, amenities: next, page: 1 });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
        <h2 className="text-base font-bold text-[var(--text-primary)]">Filter Residences</h2>
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-semibold text-[var(--accent-teal-strong)] hover:underline cursor-pointer"
        >
          Reset all
        </button>
      </div>

      <div>
        <label htmlFor="filter-q" className="block text-xs font-semibold text-[var(--text-primary)]">
          Keyword search
        </label>
        <input
          id="filter-q"
          type="search"
          maxLength={120}
          value={filters.q ?? ''}
          onChange={(e) => onChange({ ...filters, q: e.target.value || undefined, page: 1 })}
          placeholder="Title, neighborhood, feature..."
          className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm"
        />
      </div>

      <div>
        <label
          htmlFor="filter-neighborhood"
          className="block text-xs font-semibold text-[var(--text-primary)]"
        >
          Neighborhood
        </label>
        <select
          id="filter-neighborhood"
          value={filters.neighborhood ?? ''}
          onChange={(e) =>
            onChange({ ...filters, neighborhood: e.target.value || undefined, page: 1 })
          }
          className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
        >
          <option value="">All neighborhoods</option>
          {DHAKA_NEIGHBORHOODS.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div>
          <label
            htmlFor="filter-total-budget"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Max Total Monthly (BDT)
          </label>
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
            className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm tabular-nums"
          />
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Base rent + service charge + est. utilities
          </p>
        </div>

        <div>
          <label
            htmlFor="filter-rent-only"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Max Base Rent Only (BDT)
          </label>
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
            className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="filter-beds" className="block text-xs font-semibold text-[var(--text-primary)]">
            Min Beds
          </label>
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
            className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            <option value="">Any</option>
            <option value="0">Studio+</option>
            <option value="1">1+</option>
            <option value="2">2+</option>
            <option value="3">3+</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-baths" className="block text-xs font-semibold text-[var(--text-primary)]">
            Min Baths
          </label>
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
            className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            <option value="">Any</option>
            <option value="1">1+</option>
            <option value="2">2+</option>
            <option value="3">3+</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="filter-type" className="block text-xs font-semibold text-[var(--text-primary)]">
            Type
          </label>
          <select
            id="filter-type"
            value={filters.propertyType ?? ''}
            onChange={(e) =>
              onChange({ ...filters, propertyType: e.target.value || undefined, page: 1 })
            }
            className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            <option value="">Any</option>
            <option value="APARTMENT">Apartment</option>
            <option value="STUDIO">Studio</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-furnishing" className="block text-xs font-semibold text-[var(--text-primary)]">
            Furnishing
          </label>
          <select
            id="filter-furnishing"
            value={filters.furnishing ?? ''}
            onChange={(e) =>
              onChange({ ...filters, furnishing: e.target.value || undefined, page: 1 })
            }
            className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            <option value="">Any</option>
            <option value="UNFURNISHED">Unfurnished</option>
            <option value="SEMI_FURNISHED">Semi-furnished</option>
            <option value="FURNISHED">Furnished</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="filter-status" className="block text-xs font-semibold text-[var(--text-primary)]">
          Availability Status
        </label>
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
          className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
        >
          <option value="AVAILABLE">Available</option>
          <option value="ALL">All Statuses</option>
          <option value="UNAVAILABLE">Unavailable</option>
        </select>
      </div>

      <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium text-[var(--text-primary)] cursor-pointer">
        <input
          type="checkbox"
          checked={filters.petsAllowed === true}
          onChange={(e) =>
            onChange({ ...filters, petsAllowed: e.target.checked ? true : undefined, page: 1 })
          }
          className="h-4 w-4 accent-[var(--accent-btn)]"
        />
        <span>Pet-friendly only</span>
      </label>

      <fieldset>
        <legend className="text-xs font-semibold text-[var(--text-primary)]">Required Amenities</legend>
        <div className="mt-2 grid grid-cols-1 gap-1.5">
          {Object.entries(AMENITY_LABELS).map(([code, label]) => {
            const checked = (filters.amenities ?? []).includes(code);
            return (
              <label key={code} className="flex min-h-9 items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleAmenity(code)}
                  className="h-4 w-4 accent-[var(--accent-btn)]"
                />
                <span>{label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label htmlFor="filter-sort" className="block text-xs font-semibold text-[var(--text-primary)]">
          Sort order
        </label>
        <select
          id="filter-sort"
          value={filters.sort ?? 'newest'}
          onChange={(e) => onChange({ ...filters, sort: e.target.value, page: 1 })}
          className="mt-1.5 w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm"
        >
          <option value="newest">Newest listings</option>
          <option value="total_cost_asc">Lowest total monthly cost</option>
          <option value="rent_asc">Lowest base rent</option>
          <option value="area_desc">Largest size (sqft)</option>
          <option value="rating_desc">Highest rated</option>
        </select>
      </div>
    </div>
  );
}
