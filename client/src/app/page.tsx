'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BedDouble, MapPin, Search, Sparkles, Wallet } from 'lucide-react';
import { PropertyCard } from '@/components/property-card';
import { useProperties } from '@/hooks/useProperties';
import { DHAKA_NEIGHBORHOODS } from '@/lib/formatting';
import styles from './home.module.css';

const popular = ['Dhanmondi', 'Gulshan', 'Banani', 'Uttara', 'Mirpur', 'Bashundhara'];

export default function HomePage() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useProperties({
    limit: 6, status: 'AVAILABLE', sort: 'newest',
  });

  function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === 'string' && value) params.set(key, value);
    });
    router.push(params.size ? '/properties?' + params : '/properties');
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
      <section className={styles.hero} aria-labelledby="home-title">
        <img src="/images/properties/hero-residence.jpg" alt="" fetchPriority="high" />
        <h1 id="home-title">Find your next home<br />in <em>Dhaka.</em></h1>
        <p>Compare rent, service charges and estimated utilities before you move in.</p>
        <Link href="/chat" className={styles.advisor}>
          <Sparkles size={17} aria-hidden /> Ask AI Advisor <ArrowRight size={16} aria-hidden />
        </Link>
        <form className={styles.search} onSubmit={search} aria-label="Find a rental">
          <div>
            <label htmlFor="home-area"><MapPin aria-hidden /> Neighborhood</label>
            <select id="home-area" name="neighborhood">
              <option value="">All of Dhaka</option>
              {DHAKA_NEIGHBORHOODS.map(area => <option key={area}>{area}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="home-budget"><Wallet aria-hidden /> Max monthly (৳)</label>
            <input id="home-budget" name="maxTotalMonthlyCost" type="number" inputMode="numeric"
              min={0} max={10000000} placeholder="Any budget" />
          </div>
          <div>
            <label htmlFor="home-beds"><BedDouble aria-hidden /> Bedrooms</label>
            <select id="home-beds" name="minBedrooms">
              <option value="">Any size</option>
              {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}+</option>)}
            </select>
          </div>
          <button type="submit"><Search size={20} aria-hidden />Find Homes</button>
        </form>
      </section>

      <nav aria-label="Popular neighborhoods" className={styles.areas}>
        <span>Popular areas</span>
        {popular.map(area => <Link key={area} href={'/properties?neighborhood=' + area}>{area}</Link>)}
      </nav>

      <section aria-labelledby="latest">
        <div className="mb-5 flex items-baseline justify-between gap-3">
          <h2 id="latest" className="font-display text-3xl font-normal sm:text-[42px]">Latest rentals</h2>
          <Link href="/properties" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--accent-teal-strong)] hover:underline">
            View all homes <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        {isLoading ? (
          <div role="status" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">Loading homes…</span>
            {[1, 2, 3].map(i => <div key={i} className="aspect-[3/2] rounded-2xl bg-[var(--bg-muted)] motion-safe:animate-pulse" />)}
          </div>
        ) : isError ? (
          <p role="alert">We couldn’t load the latest homes. <button onClick={() => refetch()} className="min-h-11 cursor-pointer font-semibold underline">Try again</button></p>
        ) : data?.data.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.data.map(property => <PropertyCard property={property} key={property.id} />)}
          </div>
        ) : <p role="status">No homes are available right now. Check back soon.</p>}
      </section>
      <Link href="/compare" className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[var(--bg-teal-soft)] p-6 sm:p-9">
        <div>
          <h2 className="text-xl">Deciding between homes?</h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Select Compare on two to four listings to see monthly and move-in costs side by side.</p>
        </div>
        <span className="inline-flex items-center gap-2 font-semibold text-[var(--accent-teal-strong)]">Compare homes <ArrowRight size={18} aria-hidden /></span>
      </Link>
    </div>
  );
}
