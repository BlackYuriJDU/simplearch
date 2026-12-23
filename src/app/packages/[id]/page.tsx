import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  derivePackagePages,
  getPackagePageBySlug,
  installCommands,
  selectorPreselectPath,
} from "@/lib/packagePages";
import {
  allPackageNames,
  hasAurPackages,
  packageSourceLabel,
} from "@/lib/packageTokens";

export const dynamicParams = false;

export function generateStaticParams() {
  return derivePackagePages().map((entry) => ({ id: entry.slug }));
}

function pageUrl(slug: string) {
  return `https://simplearch.live/packages/${slug}/`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const entry = getPackagePageBySlug(id);
  if (!entry) return {};
  const { pkg, category } = entry;
  const title = `${pkg.name} on Arch Linux — SimpleArch`;
  const description = `${pkg.description} Part of the ${category.name} category in the SimpleArch post-install selector (${packageSourceLabel(pkg) === "repo" ? "official repos" : packageSourceLabel(pkg) === "aur" ? "AUR" : "official repos + AUR"}: ${allPackageNames(pkg).join(" ")}).`;
  return {
    title,
    description,
    alternates: { canonical: pageUrl(entry.slug) },
    openGraph: {
      type: "website",
      url: pageUrl(entry.slug),
      siteName: "SimpleArch",
      title,
      description,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "SimpleArch" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og.png"] },
  };
}

export default async function PackagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const entry = getPackagePageBySlug(id);
  if (!entry) notFound();
  const { pkg, category, related } = entry;

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: pkg.name,
    description: pkg.description,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Arch Linux",
    url: pageUrl(entry.slug),
    ...(pkg.websiteUrl ? { sameAs: [pkg.websiteUrl] } : {}),
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <nav className="font-mono text-xs text-neutral-500">
        <Link href="/" className="text-[#1793d1] hover:underline">
          SimpleArch
        </Link>{" "}
        / packages / <span className="text-neutral-300">{pkg.id}</span>
      </nav>

      <header className="mt-6 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-2 flex-wrap font-mono text-xs text-neutral-500">
          <span>{category.phase.title}</span>
          <span>/</span>
          <span>{category.name}</span>
          <span
            className={
              hasAurPackages(pkg)
                ? "uppercase text-[10px] px-1.5 py-0.5 rounded border border-amber-900/60 bg-amber-950/40 text-amber-400"
                : "uppercase text-[10px] px-1.5 py-0.5 rounded border border-neutral-800 bg-neutral-900 text-neutral-400"
            }
          >
            {packageSourceLabel(pkg) === "repo"
              ? "official repos"
              : packageSourceLabel(pkg)}
          </span>
          {pkg.recommended && (
            <span className="uppercase text-[10px] px-1.5 py-0.5 rounded border border-[#1793d1]/40 bg-[#1793d1]/10 text-[#1793d1]">
              recommended
            </span>
          )}
          {typeof pkg.stabilityScore === "number" && (
            <span className="text-[11px]">
              stability {pkg.stabilityScore}/10
            </span>
          )}
        </div>

        <h1 className="mt-3 font-mono text-2xl sm:text-3xl font-bold tracking-tight text-neutral-100 break-words">
          {pkg.name}
        </h1>
        <p className="mt-3 max-w-3xl leading-relaxed text-neutral-300">
          {pkg.description}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3 font-mono text-xs">
          {/* Plain anchor on purpose: full page load so the selector
              provider re-reads the ?c= config on mount. */}
          <a
            href={selectorPreselectPath(entry)}
            className="inline-flex items-center min-h-11 sm:min-h-0 rounded bg-[#1793d1] px-3 py-1.5 font-semibold text-black hover:bg-[#1f9fe0]"
          >
            Open in selector with {pkg.name} selected
          </a>
          {pkg.websiteUrl && (
            <a
              href={pkg.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1793d1] hover:underline"
            >
              Official website
            </a>
          )}
          {pkg.githubUrl && (
            <a
              href={pkg.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1793d1] hover:underline"
            >
              Source repository
            </a>
          )}
        </div>
      </header>

      <section className="mt-8">
        <h2 className="font-mono text-lg font-semibold text-neutral-100">
          Install on Arch Linux
        </h2>
        <p className="mt-2 text-sm text-neutral-400">
          Package{" "}
          <code className="font-mono text-neutral-200">
            {allPackageNames(pkg).join(" ")}
          </code>{" "}
          from{" "}
          {packageSourceLabel(pkg) === "aur"
            ? "the AUR"
            : packageSourceLabel(pkg) === "repo"
              ? "the official repositories"
              : "the official repositories and the AUR"}
          :
        </p>
        <pre className="mt-3 overflow-x-auto rounded border border-neutral-800 bg-neutral-900/60 p-3 font-mono text-xs sm:text-sm text-neutral-200">
          {installCommands(pkg).join("\n")}
        </pre>
        {hasAurPackages(pkg) && (
          <p className="mt-2 text-xs text-neutral-500">
            Needs an AUR helper such as paru or yay; the SimpleArch selector
            can bootstrap one for you.
          </p>
        )}
        {(pkg.services?.length || pkg.userServices?.length || pkg.envVars) && (
          <div className="mt-4 space-y-1 font-mono text-xs text-neutral-400">
            {pkg.services && pkg.services.length > 0 && (
              <p>System services enabled: {pkg.services.join(", ")}</p>
            )}
            {pkg.userServices && pkg.userServices.length > 0 && (
              <p>User services enabled: {pkg.userServices.join(", ")}</p>
            )}
            {pkg.envVars &&
              Object.entries(pkg.envVars).map(([k, v]) => (
                <p key={k}>
                  {k}={v}
                </p>
              ))}
          </div>
        )}
        {pkg.targetConfigPath && (
          <p className="mt-3 font-mono text-xs text-neutral-500">
            Config path: {pkg.targetConfigPath}
          </p>
        )}
      </section>

      {((pkg.pros && pkg.pros.length > 0) ||
        (pkg.cons && pkg.cons.length > 0)) && (
        <section className="mt-10 grid gap-6 sm:grid-cols-2">
          {pkg.pros && pkg.pros.length > 0 && (
            <div>
              <h2 className="font-mono text-lg font-semibold text-neutral-100">
                Pros
              </h2>
              <ul className="mt-3 space-y-1.5 text-sm text-neutral-300">
                {pkg.pros.map((pro) => (
                  <li key={pro} className="flex gap-2">
                    <span className="font-mono font-bold text-emerald-500">+</span>
                    <span>{pro}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {pkg.cons && pkg.cons.length > 0 && (
            <div>
              <h2 className="font-mono text-lg font-semibold text-neutral-100">
                Cons
              </h2>
              <ul className="mt-3 space-y-1.5 text-sm text-neutral-400">
                {pkg.cons.map((con) => (
                  <li key={con} className="flex gap-2">
                    <span className="font-mono font-bold text-neutral-600">-</span>
                    <span>{con}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {pkg.tags && pkg.tags.length > 0 && (
        <section className="mt-10">
          <h2 className="font-mono text-lg font-semibold text-neutral-100">
            Tags
          </h2>
          <div className="mt-3 flex flex-wrap gap-2 font-mono text-xs">
            {pkg.tags.map((tag) => (
              <span
                key={tag}
                className="rounded border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-neutral-400"
              >
                {tag}
              </span>
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-10 border-t border-neutral-800 pt-8">
          <h2 className="font-mono text-lg font-semibold text-neutral-100">
            Alternatives in {category.name}
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map((rel) => {
              const relEntry = derivePackagePages().find(
                (e) => e.pkg.id === rel.id && e.category.id === category.id
              );
              return (
                <li
                  key={rel.id}
                  className="rounded border border-neutral-800 bg-neutral-900/40 p-3"
                >
                  <a
                    href={`/packages/${relEntry?.slug ?? rel.id}/`}
                    className="font-mono text-sm font-semibold text-[#1793d1] hover:underline"
                  >
                    {rel.name}
                  </a>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                    {rel.description}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <footer className="mt-12 border-t border-neutral-800 pt-6 font-mono text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← Back to the selector
        </Link>
        {" · "}
        <a href="/guides/simplearch-guide/" className="hover:text-neutral-300">
          Pre-install guide
        </a>
        {" · "}
        <span>SimpleArch — simplearch.live</span>
      </footer>
    </main>
  );
}
