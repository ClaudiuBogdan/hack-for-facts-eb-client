import { forwardRef, type ReactNode } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { EntitySearchNode } from "@/schemas/entities";
import { ExternalLink, MapPin } from "lucide-react";
import {
    buildEntitySelectionPath,
    type EntitySelectionBehavior,
} from "@/lib/entity-navigation";

interface SearchResultItemProps {
    entity: EntitySearchNode;
    isActive: boolean;
    id: string;
    selectionBehavior: EntitySelectionBehavior;
    onClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
    trailingContent?: ReactNode;
    /** In place of the icon for opening a page; decorative, at its size and in its place. */
    icon?: ReactNode;
    /** A long name takes up to two lines before its „…"; otherwise one. */
    wrapName?: boolean;
}

export const SearchResultItem = forwardRef<HTMLAnchorElement, SearchResultItemProps>(
    function SearchResultItem({ entity, isActive, id, selectionBehavior, onClick, trailingContent, icon, wrapName }, ref) {
        const currentSearch = useSearch({ strict: false }) as Record<string, unknown>;
        const destination = buildEntitySelectionPath({
            cui: entity.cui,
            entityType: entity.entity_type,
            isUat: entity.is_uat,
        }, selectionBehavior);
        const iconClassName = cn(
            "h-5 w-5 text-slate-400 dark:text-slate-500 transition-colors flex-shrink-0",
            isActive ? "text-primary" : "group-hover:text-primary"
        );

        return (
            // In a narrow window the arrow keys stop it above the site's bottom bar (`MobileBottomDock`, 71 px). Not on a touch screen: there the
            // list ends at the bottom of the screen (`useKeyboardRoom`), and the last row would push the page up each time.
            <li role="option" id={id} aria-selected={isActive} className="max-md:pointer-fine:scroll-mb-24">
                <Link
                    ref={ref}
                    to={destination as '/'}
                    search={currentSearch as never}
                    preload="intent"
                    onClick={onClick}
                    className={cn(
                        "block w-full px-6 py-4 transition-colors group outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        isActive
                            ? "bg-slate-100 dark:bg-slate-600"
                            : "hover:bg-slate-50 dark:hover:bg-slate-700"
                    )}
                >
                    <div className="flex justify-between items-center">
                        <div className="flex flex-col items-start mr-4 min-w-0">
                            <div className={cn(
                                "font-semibold text-slate-800 dark:text-slate-100 transition-colors",
                                wrapName ? "line-clamp-2 break-words" : "truncate",
                                "max-w-full",
                                isActive ? "text-primary dark:text-primary-focus" : "group-hover:text-primary"
                            )}>
                                {entity.name}
                            </div>
                            <div className="text-sm text-slate-500 dark:text-slate-400">
                                CUI: {entity.cui}
                            </div>
                            {entity.uat?.county_name && (
                                <div className="mt-0.5 flex items-center text-xs text-slate-400 dark:text-slate-500">
                                    <MapPin aria-hidden="true" className="h-3.5 w-3.5 mr-1.5 flex-shrink-0" />
                                    {entity.uat.name} (Jud. {entity.uat.county_name})
                                </div>
                            )}
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                            {trailingContent ? (
                                <div className="min-w-[3rem] text-right">
                                    {trailingContent}
                                </div>
                            ) : null}
                            {icon === undefined ? (
                                <ExternalLink aria-hidden="true" className={iconClassName} />
                            ) : (
                                <span aria-hidden="true" className={cn(iconClassName, "[&>svg]:size-full")}>{icon}</span>
                            )}
                        </div>
                    </div>
                </Link>
            </li>
        );
    }
);
