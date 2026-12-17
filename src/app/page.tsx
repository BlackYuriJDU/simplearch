import { WikiLayout } from "@/components/wiki/WikiLayout";

const faqs = [
  {
    question: "Is SimpleArch a Linux distribution?",
    answer:
      "No. You install Arch Linux yourself with the official archinstall tool. SimpleArch is a companion to that process: a visual archinstall walkthrough for the install itself, then a post-install selector that generates a setup script for the desktop layer on top of your fresh Arch system.",
  },
  {
    question: "Do I need to install SimpleArch?",
    answer:
      "No. The selector runs in your browser. When you are done choosing, it generates a downloadable simplearch-install.sh and a one-line curl command you can run from a bare TTY on the new system; the hosted copy of the script expires after 24 hours.",
  },
  {
    question: "Which archinstall profile should I pick?",
    answer:
      "The recommended path is the Minimal profile, so SimpleArch controls the GPU drivers, compositor, shell components and baseline dotfiles with no package collisions. Other modes cover adding to an existing desktop install, replacing an existing desktop profile, and ancient hardware (legacy dual-core CPUs, non-Vulkan integrated GPUs, 4 GB of RAM or less).",
  },
  {
    question: "What can I choose in the selector?",
    answer:
      "The catalog currently spans 42 categories and 137 packages: installation mode, GPU drivers, display protocol, compositor or desktop environment, status bar, launcher, terminal, audio, packages, services and dotfiles, each with pros and cons. Start from the recommended defaults or clear everything and choose à la carte.",
  },
  {
    question: "Is the generated script safe to run without reading it?",
    answer:
      "No — read it first. The script installs packages, enables services and writes dotfiles (keeping .bak backups of files it replaces). SimpleArch is a young project (version 0.1.0), so expect rough edges and review the generated script before running it on real hardware.",
  },
];

const structuredData = [
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "SimpleArch",
    url: "https://simplearch.live/",
    image: "https://simplearch.live/og.png",
    description:
      "Arch Linux post-install script generator with a visual archinstall guide: choose GPU drivers, desktop, packages and services, then generate one setup script for a fresh Arch install.",
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Linux",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: [
      "Visual archinstall walkthrough prescribing the Minimal profile",
      "Post-install selector across 42 categories and 137 packages",
      "GPU driver setup for Intel, AMD, NVIDIA and virtual machines",
      "Generated POSIX shell setup script, downloadable or via a 24-hour curl link",
    ],
    sameAs: ["https://github.com/snowfox-rubait/simplearch"],
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  },
];

export default function Home() {
  return (
    <>
      {structuredData.map((entry) => (
        <script
          key={entry["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(entry) }}
        />
      ))}

      <WikiLayout />

      <section
        id="about"
        className="border-t border-neutral-800 bg-neutral-950 text-neutral-300"
      >
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
          <p className="font-mono text-xs uppercase tracking-widest text-[#1793d1]">
            About SimpleArch
          </p>
          <h2 className="mt-3 font-mono text-2xl font-bold tracking-tight text-neutral-100 sm:text-3xl">
            Arch Linux post-install script generator
          </h2>
          <p className="mt-4 max-w-3xl leading-relaxed">
            SimpleArch turns a bare{" "}
            <a
              href="https://archlinux.org"
              className="text-[#1793d1] hover:underline"
            >
              Arch Linux
            </a>{" "}
            install into a complete daily-driver desktop without locking you
            into a pre-baked distro profile. Instead of accepting someone
            else&apos;s desktop, you pick every layer yourself — GPU drivers,
            compositor or desktop environment, bar, launcher, terminal,
            audio, packages and services — and get one generated setup script
            that applies your choices to the fresh system.
          </p>

          <h3 className="mt-10 font-mono text-lg font-semibold text-neutral-100">
            How it works
          </h3>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            <li className="rounded border border-neutral-800 bg-neutral-900/40 p-4">
              <p className="font-mono text-sm font-semibold text-neutral-100">
                1. Install Arch
              </p>
              <p className="mt-2 text-sm leading-relaxed">
                Follow the{" "}
                <a
                  href="/guides/simplearch-guide/index.html"
                  className="text-[#1793d1] hover:underline"
                >
                  pre-install guide
                </a>
                , a step-by-step visual walkthrough of the official{" "}
                <a
                  href="https://wiki.archlinux.org/title/Archinstall"
                  className="text-[#1793d1] hover:underline"
                >
                  archinstall
                </a>{" "}
                tool using the Minimal profile, with screenshots for each
                step.
              </p>
            </li>
            <li className="rounded border border-neutral-800 bg-neutral-900/40 p-4">
              <p className="font-mono text-sm font-semibold text-neutral-100">
                2. Pick your setup
              </p>
              <p className="mt-2 text-sm leading-relaxed">
                Use the selector above: 42 categories and 137 packages, each
                with pros and cons. Start from the recommended defaults or
                clear everything and choose à la carte.
              </p>
            </li>
            <li className="rounded border border-neutral-800 bg-neutral-900/40 p-4">
              <p className="font-mono text-sm font-semibold text-neutral-100">
                3. Generate and review
              </p>
              <p className="mt-2 text-sm leading-relaxed">
                Download <code className="font-mono">simplearch-install.sh</code>{" "}
                or use the one-line curl command (hosted copy expires in 24
                hours). Read the script before running it on your new Arch
                system — it installs packages, enables services and writes
                dotfiles with .bak backups.
              </p>
            </li>
          </ol>

          <h3 className="mt-10 font-mono text-lg font-semibold text-neutral-100">
            Who it is for
          </h3>
          <p className="mt-3 max-w-3xl leading-relaxed">
            People installing Arch who want guidance through archinstall and
            an à-la-carte post-install selector instead of a monolithic,
            opinionated desktop profile. Modes cover the recommended Minimal
            base, additions on top of an existing desktop install, replacing
            an existing desktop profile, and ancient hardware. The source is
            open on{" "}
            <a
              href="https://github.com/snowfox-rubait/simplearch"
              className="text-[#1793d1] hover:underline"
            >
              GitHub
            </a>
            , and contributions are welcome.
          </p>

          <h3 className="mt-10 font-mono text-lg font-semibold text-neutral-100">
            Frequently asked questions
          </h3>
          <div className="mt-4 divide-y divide-neutral-800 border-y border-neutral-800">
            {faqs.map((faq) => (
              <details key={faq.question} className="group py-4">
                <summary className="cursor-pointer font-mono text-sm font-semibold text-neutral-100 marker:text-[#1793d1]">
                  {faq.question}
                </summary>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>

          <footer className="mt-10 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-neutral-500">
            <a href="#about" className="hover:text-neutral-300">
              About
            </a>
            <a
              href="/guides/simplearch-guide/index.html"
              className="hover:text-neutral-300"
            >
              Pre-install guide
            </a>
            <a
              href="https://github.com/snowfox-rubait/simplearch"
              className="hover:text-neutral-300"
            >
              GitHub
            </a>
            <span>SimpleArch — simplearch.live</span>
          </footer>
        </div>
      </section>
    </>
  );
}
