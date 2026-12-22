"use client";

import React, { useMemo } from "react";
import { useCatalog } from "@/context/CatalogContext";
import { WikiPackageCard } from "@/components/wiki/WikiPackageCard";
import { ChevronLeft, ChevronRight, RotateCcw, CheckCheck, Info, SearchX } from "lucide-react";
import { searchCatalog, countSearchResults } from "@/lib/search";
import { derivePackagePages } from "@/lib/packagePages";

export const WikiCategoryView: React.FC = () => {
  const {
    categories,
    selectedCategory,
    activeCategories,
    setSelectedCategoryId,
    selections,
    togglePackage,
    clearCategory,
    isPackageSelected,
    searchQuery,
    setSearchQuery
  } = useCatalog();

  const slugByCategoryPackage = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of derivePackagePages(categories)) {
      map.set(`${entry.category.id}:${entry.pkg.id}`, entry.slug);
    }
    return map;
  }, [categories]);

  // Search view: matches across ALL categories (including ones hidden
  // by dependsOn gating, marked inactive below). Selections are never
  // touched by searching; toggling a result uses the normal logic and
  // takes effect if/when its category becomes active.
  if (searchQuery.trim()) {
    const groups = searchCatalog(categories, searchQuery);
    const total = countSearchResults(groups);
    const activeIds = new Set(activeCategories.map((c) => c.id));
    return (
      <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 max-w-4xl">
        <div className="space-y-2 border-b border-neutral-800 pb-4">
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 font-mono tracking-tight">
            Search results
          </h2>
          <p className="text-xs text-neutral-400 font-mono" aria-live="polite">
            {total} {total === 1 ? "package" : "packages"} matching &quot;
            {searchQuery}&quot; in {groups.length}{" "}
            {groups.length === 1 ? "category" : "categories"}.{" "}
            <button
              onClick={() => setSearchQuery("")}
              className="text-[#1793d1] hover:underline cursor-pointer"
            >
              Clear search
            </button>
          </p>
        </div>

        {total === 0 && (
          <div className="p-8 border border-neutral-800 border-dashed rounded text-center text-xs font-mono text-neutral-500 space-y-2">
            <SearchX className="w-5 h-5 mx-auto text-neutral-600" />
            <p>No packages match &quot;{searchQuery}&quot;.</p>
            <p>Try a package name, a tag like &quot;wayland&quot;, or a category.</p>
          </div>
        )}

        {groups.map(({ category, packages }) => (
          <section key={category.id} className="space-y-3">
            <h3 className="font-mono text-sm font-semibold text-neutral-200 flex items-center gap-2 flex-wrap">
              {category.name}
              <span className="text-[11px] font-normal text-neutral-500">
                {category.phase.title}
              </span>
              {!activeIds.has(category.id) && (
                <span
                  className="text-[10px] uppercase px-1.5 py-0.5 rounded border border-amber-900/60 bg-amber-950/40 text-amber-400"
                  title="This category is hidden by your current choices; selections here apply if it becomes active"
                >
                  currently inactive
                </span>
              )}
            </h3>
            {packages.map((pkg) => (
              <WikiPackageCard
                key={pkg.id}
                packageItem={pkg}
                packageSlug={slugByCategoryPackage.get(`${category.id}:${pkg.id}`)}
                selectionType={category.selectionType}
                isSelected={isPackageSelected(category.id, pkg.id)}
                onToggle={() => togglePackage(category.id, pkg.id)}
              />
            ))}
          </section>
        ))}
      </div>
    );
  }

  if (!selectedCategory) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-neutral-500 font-mono text-xs">
        Select a category from the contents sidebar to begin.
      </div>
    );
  }

  // Find index among active categories
  const currentIndex = activeCategories.findIndex((c) => c.id === selectedCategory.id);
  const prevCategory = currentIndex > 0 ? activeCategories[currentIndex - 1] : null;
  const nextCategory = currentIndex < activeCategories.length - 1 ? activeCategories[currentIndex + 1] : null;

  const selectedPkgIds = selections[selectedCategory.id] || [];

  const handleSelectRecommended = () => {
    const recPkgs = selectedCategory.packages.filter((p) => p.recommended).map((p) => p.id);
    if (recPkgs.length > 0) {
      recPkgs.forEach((id) => {
        if (!selectedPkgIds.includes(id)) {
          togglePackage(selectedCategory.id, id);
        }
      });
    } else if (selectedCategory.packages.length > 0) {
      togglePackage(selectedCategory.id, selectedCategory.packages[0].id);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 max-w-4xl">
      {/* Category Header */}
      <div className="space-y-2 border-b border-neutral-800 pb-4">
        <div className="flex items-center gap-2 flex-wrap text-xs font-mono text-neutral-500">
          <span>{selectedCategory.phase.title}</span>
          <span>/</span>
          <span>Category {selectedCategory.order}</span>
          <span>•</span>
          <span className="uppercase text-[10px] px-1.5 py-0.2 rounded bg-neutral-900 border border-neutral-800 text-neutral-400">
            {selectedCategory.selectionType === "single" ? "Single Selection" : "Multiple Selections"}
          </span>
          {selectedCategory.optional && (
            <span className="text-[10px] text-neutral-500">(Optional)</span>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-4 flex-wrap">
          <h2 className="text-xl md:text-2xl font-bold text-neutral-100 font-mono tracking-tight">
            {selectedCategory.name}
          </h2>

          {/* Quick Actions */}
          <div className="flex items-center gap-2 text-xs font-mono">
            <button
              onClick={handleSelectRecommended}
              className="text-[#1793d1] hover:underline flex items-center gap-1 cursor-pointer min-h-11 sm:min-h-0 px-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Recommended</span>
            </button>
            {selectedPkgIds.length > 0 && (
              <>
                <span className="text-neutral-700">|</span>
                <button
                  onClick={() => clearCategory(selectedCategory.id)}
                  className="text-neutral-500 hover:text-neutral-300 flex items-center gap-1 cursor-pointer min-h-11 sm:min-h-0 px-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear ({selectedPkgIds.length})</span>
                </button>
              </>
            )}
          </div>
        </div>

        <p className="text-xs text-neutral-400 leading-relaxed font-sans">
          {selectedCategory.shortDesc}
        </p>

        {selectedCategory.detailedDesc && (
          <p className="text-xs text-neutral-500 leading-relaxed font-sans italic">
            {selectedCategory.detailedDesc}
          </p>
        )}

        {/* Dependency Notice (if any) */}
        {selectedCategory.dependsOn && (
          <div className="flex items-center gap-2 p-2 rounded bg-neutral-900 border border-neutral-800 text-xs font-mono text-neutral-400">
            <Info className="w-3.5 h-3.5 text-[#1793d1] shrink-0" />
            <span>
              Condition: Dependent on parent category <code>{selectedCategory.dependsOn.category}</code>.
            </span>
          </div>
        )}
      </div>

      {/* Package Options Grid / List */}
      <div className="space-y-3">
        {selectedCategory.packages.map((pkg) => (
          <WikiPackageCard
            key={pkg.id}
            packageItem={pkg}
            packageSlug={slugByCategoryPackage.get(`${selectedCategory.id}:${pkg.id}`)}
            selectionType={selectedCategory.selectionType}
            isSelected={isPackageSelected(selectedCategory.id, pkg.id)}
            onToggle={() => togglePackage(selectedCategory.id, pkg.id)}
          />
        ))}

        {selectedCategory.packages.length === 0 && (
          <div className="p-8 border border-neutral-800 border-dashed rounded text-center text-xs font-mono text-neutral-500">
            No packages defined for this category.
          </div>
        )}
      </div>

      {/* Category Footer Navigation */}
      <div className="pt-6 border-t border-neutral-800 flex items-center justify-between gap-4 font-mono text-xs">
        {prevCategory ? (
          <button
            onClick={() => setSelectedCategoryId(prevCategory.id)}
            className="flex items-center gap-1.5 min-h-11 sm:min-h-0 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900 px-3 py-1.5 rounded border border-neutral-800 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="truncate max-w-[104px] sm:max-w-[160px]">{prevCategory.name}</span>
          </button>
        ) : (
          <div />
        )}

        {nextCategory ? (
          <button
            onClick={() => setSelectedCategoryId(nextCategory.id)}
            className="flex items-center gap-1.5 min-h-11 sm:min-h-0 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900 px-3 py-1.5 rounded border border-neutral-800 transition-colors cursor-pointer ml-auto"
          >
            <span className="truncate max-w-[104px] sm:max-w-[160px]">{nextCategory.name}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
};
