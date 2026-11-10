import Markdown from 'react-native-markdown-display';
import { ScrollView, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { ReactNode } from 'react';

import { Radius, Spacing, palette } from '@/constants/theme';
import type { NebulaChartConfig } from '@/features/nebula/types';

type MessageSegment =
  | { id: string; kind: 'markdown'; value: string }
  | { id: string; kind: 'chart'; value: NebulaChartConfig };

type NebulaMessageContentProps = {
  content: string;
  isUser: boolean;
};

export function NebulaMessageContent({ content, isUser }: NebulaMessageContentProps) {
  const segments = parseMessageSegments(content);

  return (
    <View style={styles.container}>
      {segments.map((segment) => {
        if (segment.kind === 'chart') {
          return <NebulaChart key={segment.id} config={segment.value} />;
        }

        if (!segment.value.trim()) {
          return null;
        }

        return (
          <Markdown
            key={segment.id}
            rules={markdownRules}
            style={isUser ? userMarkdownStyles : assistantMarkdownStyles}>
            {segment.value}
          </Markdown>
        );
      })}
    </View>
  );
}

const markdownRules = {
  table: (node: { key: string }, children: ReactNode) => (
    <ScrollView
      horizontal
      key={node.key}
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      style={styles.tableScroll}>
      <View style={styles.tableInner}>{children}</View>
    </ScrollView>
  ),
};

function NebulaChart({ config }: { config: NebulaChartConfig }) {
  return (
    <View style={styles.chartShell}>
      <WebView
        originWhitelist={['*']}
        scrollEnabled={false}
        source={{ html: createChartHtml(config) }}
        style={styles.chartWebView}
      />
    </View>
  );
}

function parseMessageSegments(content: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const chartBlockPattern = /```(?:nebula-chart|chartjs|json)\s*([\s\S]*?)```/gi;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = chartBlockPattern.exec(content))) {
    const markdownBefore = content.slice(cursor, match.index);

    if (markdownBefore) {
      segments.push({ id: `markdown-${index}`, kind: 'markdown', value: markdownBefore });
      index += 1;
    }

    const chartConfig = parseChartConfig(match[1] ?? '');

    if (chartConfig) {
      segments.push({ id: `chart-${index}`, kind: 'chart', value: chartConfig });
    } else {
      segments.push({ id: `markdown-${index}`, kind: 'markdown', value: match[0] ?? '' });
    }

    index += 1;
    cursor = chartBlockPattern.lastIndex;
  }

  const markdownAfter = content.slice(cursor);

  if (markdownAfter || segments.length === 0) {
    segments.push({ id: `markdown-${index}`, kind: 'markdown', value: markdownAfter || content });
  }

  return segments;
}

function parseChartConfig(value: string): NebulaChartConfig | null {
  try {
    const parsed = JSON.parse(value) as NebulaChartConfig;

    if (!parsed.type || !Array.isArray(parsed.labels) || !Array.isArray(parsed.datasets)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function createChartHtml(config: NebulaChartConfig) {
  const chartConfig = JSON.stringify({
    data: {
      datasets: config.datasets,
      labels: config.labels,
    },
    options: {
      animation: false,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          labels: {
            boxWidth: 10,
            color: '#49566a',
            font: { size: 11 },
          },
        },
        title: {
          display: Boolean(config.title),
          text: config.title,
        },
      },
      responsive: true,
    },
    type: config.type,
  });

  return `
<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html, body { margin: 0; padding: 0; background: transparent; }
      .wrap { height: 210px; width: 100%; }
      canvas { display: block; }
    </style>
  </head>
  <body>
    <div class="wrap"><canvas id="chart"></canvas></div>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.9/dist/chart.umd.min.js"></script>
    <script>
      const config = ${chartConfig};
      new Chart(document.getElementById('chart'), config);
    </script>
  </body>
</html>`;
}

const baseMarkdown = {
  body: {
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: 20,
  },
  code_inline: {
    borderRadius: 5,
    fontSize: 13,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  fence: {
    borderRadius: Radius.sm,
    fontSize: 12,
    padding: Spacing.three,
  },
  paragraph: {
    marginBottom: 0,
    marginTop: 0,
  },
  table: {
    borderColor: palette.border,
    borderRadius: Radius.sm,
    borderWidth: 1,
    overflow: 'hidden' as const,
  },
  thead: {
    backgroundColor: '#f4f7fb',
  },
  th: {
    borderColor: palette.border,
    borderRightWidth: 1,
    color: palette.ink,
    flexGrow: 0,
    flexShrink: 0,
    fontSize: 12,
    fontWeight: '900' as const,
    minWidth: 116,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  tr: {
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
  },
  td: {
    borderColor: palette.border,
    borderRightWidth: 1,
    color: palette.ink,
    flexGrow: 0,
    flexShrink: 0,
    fontSize: 12,
    fontWeight: '600' as const,
    lineHeight: 18,
    minWidth: 116,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
};

const assistantMarkdownStyles = StyleSheet.create({
  ...baseMarkdown,
  body: {
    ...baseMarkdown.body,
    color: palette.ink,
  },
  code_inline: {
    ...baseMarkdown.code_inline,
    backgroundColor: '#eef2f8',
    color: palette.ink,
  },
  fence: {
    ...baseMarkdown.fence,
    backgroundColor: '#eef2f8',
    color: palette.ink,
  },
});

const userMarkdownStyles = StyleSheet.create({
  ...baseMarkdown,
  body: {
    ...baseMarkdown.body,
    color: '#ffffff',
  },
  code_inline: {
    ...baseMarkdown.code_inline,
    backgroundColor: 'rgba(255,255,255,0.18)',
    color: '#ffffff',
  },
  fence: {
    ...baseMarkdown.fence,
    backgroundColor: 'rgba(255,255,255,0.18)',
    color: '#ffffff',
  },
});

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  chartShell: {
    backgroundColor: '#ffffff',
    borderColor: palette.border,
    borderRadius: Radius.md,
    borderWidth: 1,
    height: 230,
    overflow: 'hidden',
    width: 280,
  },
  chartWebView: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  tableInner: {
    minWidth: 280,
  },
  tableScroll: {
    maxWidth: '100%',
  },
});
