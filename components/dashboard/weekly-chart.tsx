"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const config = {
  completedTasks: { label: "Tamamlanan görev", color: "var(--chart-1)" },
  workLogs: { label: "İş kaydı", color: "var(--chart-2)" },
} satisfies ChartConfig;

export type WeeklyPoint = { key: string; label: string; completedTasks: number; workLogs: number };

/** Son 7 günün tamamlanan görev ve iş kaydı sayıları (gruplanmış sütun grafik). */
export function WeeklyChart({ data }: { data: WeeklyPoint[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full">
      <BarChart data={data} margin={{ left: -20, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={40} />
        <ChartTooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="completedTasks" fill="var(--color-completedTasks)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="workLogs" fill="var(--color-workLogs)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ChartContainer>
  );
}
