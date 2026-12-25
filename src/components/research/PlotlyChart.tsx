'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { Config, Data, Layout } from 'plotly.js-dist-min';
import { useTheme } from '@/components/ThemeProvider';

export interface PlotlyChartHandle {
  downloadImage: (
    format: 'png' | 'svg',
    filename: string,
    width?: number,
    height?: number
  ) => Promise<void>;
}

interface PlotlyChartProps {
  data: Data[];
  layout: Partial<Layout>;
  config?: Partial<Config>;
  className?: string;
  height?: number;
  ariaLabel: string;
}

type PlotlyModule = typeof import('plotly.js-dist-min');

export const PlotlyChart = forwardRef<PlotlyChartHandle, PlotlyChartProps>(
  function PlotlyChart(
    { data, layout, config, className = '', height = 340, ariaLabel },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const plotlyRef = useRef<PlotlyModule | null>(null);
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    useImperativeHandle(ref, () => ({
      async downloadImage(format, filename, width = 1200, heightPx = 640) {
        if (!containerRef.current) return;
        const Plotly = plotlyRef.current ?? (await import('plotly.js-dist-min'));
        plotlyRef.current = Plotly;
        await Plotly.downloadImage(containerRef.current, {
          format,
          filename,
          width,
          height: heightPx,
          scale: format === 'png' ? 2 : 1,
        });
      },
    }));

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      let cancelled = false;

      const surfaceBg = isDark ? '#111A1A' : '#FFFFFF';
      const textColor = isDark ? '#F3F5F4' : '#0E1415';
      const mutedColor = isDark ? '#A3ADAC' : '#5C7270';
      const gridColor = isDark ? 'rgba(26, 64, 64, 0.55)' : '#E2EBEA';
      const hoverBg = isDark ? '#172222' : '#0E1415';
      const hoverBorder = isDark ? '#EDCB5C' : '#0E1415';

      const mergedLayout: Partial<Layout> = {
        autosize: true,
        height,
        paper_bgcolor: surfaceBg,
        plot_bgcolor: surfaceBg,
        font: {
          family: 'var(--font-geist-sans), system-ui, -apple-system, sans-serif',
          color: textColor,
          size: 12,
        },
        hoverlabel: {
          bgcolor: hoverBg,
          bordercolor: hoverBorder,
          font: {
            family: 'var(--font-geist-mono), ui-monospace, monospace',
            color: '#F3F5F4',
            size: 11,
          },
        },
        ...layout,
        xaxis: {
          gridcolor: gridColor,
          linecolor: gridColor,
          tickfont: { color: mutedColor, size: 11 },
          title: layout.xaxis?.title,
          ...layout.xaxis,
        },
        yaxis: {
          gridcolor: gridColor,
          linecolor: gridColor,
          tickfont: { color: mutedColor, size: 11 },
          title: layout.yaxis?.title,
          ...layout.yaxis,
        },
      };

      const mergedConfig: Partial<Config> = {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'],
        ...config,
      };

      void import('plotly.js-dist-min').then((mod) => {
        if (cancelled || !containerRef.current) return;
        const Plotly = mod.default ?? mod;
        plotlyRef.current = Plotly as unknown as PlotlyModule;
        void Plotly.react(containerRef.current, data, mergedLayout, mergedConfig);
      });

      return () => {
        cancelled = true;
      };
    }, [data, layout, config, height, isDark]);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const observer = new ResizeObserver(() => {
        if (el.clientWidth > 0 && plotlyRef.current) {
          plotlyRef.current.Plots.resize(el);
        }
      });
      observer.observe(el);

      return () => {
        observer.disconnect();
        if (plotlyRef.current) {
          plotlyRef.current.purge(el);
        }
      };
    }, []);

    return (
      <div
        ref={containerRef}
        role="img"
        aria-label={ariaLabel}
        className={`w-full min-w-0 ${className}`}
        style={{ minHeight: height }}
      />
    );
  }
);
