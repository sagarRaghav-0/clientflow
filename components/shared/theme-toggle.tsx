"use client";

import { cn } from "@/lib/utils";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const themes = [
    {
        value: "light",
        label: "Light",
        icon: Sun,
    },
    {
        value: "dark",
        label: "Dark",
        icon: Moon,
    },
    {
        value: "system",
        label: "System",
        icon: Monitor,
    },
] as const;

const subscribe = () => () => { };

export function ThemeToggle() {
    const { theme, setTheme } = useTheme();

    const mounted = useSyncExternalStore(
        subscribe,
        () => true,
        () => false
    );

    return (
        <div
            role="group"
            aria-label="Theme preference"
            className="inline-flex items-center gap-1 rounded-xl border bg-muted p-1"
        >
            {themes.map((item) => {
                const Icon = item.icon;
                const isActive = mounted && theme === item.value;

                return (
                    <button
                        key={item.value}
                        type="button"
                        aria-label={`${item.label} theme`}
                        aria-pressed={isActive}
                        onClick={() => setTheme(item.value)}
                        className={cn(
                            "flex items-center gap-2 rounded-lg px-3 py-2",
                            "text-sm font-medium transition-colors",
                            "focus-visible:outline-none focus-visible:ring-2",
                            "focus-visible:ring-ring",
                            isActive
                                ? "bg-background text-primary shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        <Icon className="size-4" />

                        <span className="hidden sm:inline">
                            {item.label}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}