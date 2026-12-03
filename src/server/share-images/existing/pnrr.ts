import { createElement } from 'react'
import type { PnrrShareImageViewModel } from './pnrr-data'

const IMAGE_WIDTH = 1200
const IMAGE_HEIGHT = 630

function renderMetric(
  label: string,
  value: string,
  color: string,
  options: {
    readonly flex?: number
    readonly valueFontSize?: number
  } = {},
) {
  return createElement(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: options.flex ?? 1,
        minWidth: 0,
        border: '3px solid #111827',
        backgroundColor: '#f8fafc',
        padding: '18px 20px',
      },
    },
    createElement(
      'div',
      {
        style: {
          color: '#475569',
          fontSize: 18,
          fontWeight: 700,
          textTransform: 'uppercase',
        },
      },
      label,
    ),
    createElement(
      'div',
      {
        style: {
          color,
          fontSize: options.valueFontSize ?? 42,
          fontWeight: 800,
          lineHeight: 1.1,
          marginTop: 8,
        },
      },
      value,
    ),
  )
}

export function renderPnrrCard({ data: viewModel }: { readonly data: PnrrShareImageViewModel }) {
  return createElement(
    'div',
    {
      style: {
        width: `${IMAGE_WIDTH}px`,
        height: `${IMAGE_HEIGHT}px`,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Inter',
        backgroundColor: '#f3f4f6',
        color: '#111827',
        padding: '46px',
      },
    },
    createElement(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          border: '8px solid #111827',
          backgroundColor: '#ffffff',
          padding: '36px 42px',
        },
      },
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 26,
          },
        },
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              backgroundColor: '#bbf7d0',
              border: '3px solid #111827',
              padding: '8px 16px',
              fontSize: 22,
              fontWeight: 800,
            },
          },
          viewModel.badge,
        ),
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              color: '#475569',
              fontSize: 20,
              fontWeight: 700,
            },
          },
          viewModel.updatedLabel,
        ),
      ),
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            marginBottom: 28,
          },
        },
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              color: '#111827',
              fontSize: 72,
              fontWeight: 800,
              lineHeight: 0.95,
              letterSpacing: 0,
            },
          },
          viewModel.title,
        ),
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              color: '#475569',
              fontSize: 30,
              fontWeight: 700,
              marginTop: 16,
            },
          },
          viewModel.subtitle,
        ),
      ),
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            gap: 16,
            marginBottom: 24,
          },
        },
        ...viewModel.metrics.map((metric) =>
          renderMetric(metric.label, metric.value, metric.color, {
            valueFontSize: 38,
          }),
        ),
      ),
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            gap: 18,
            marginTop: 'auto',
          },
        },
        ...viewModel.footer.map((item) =>
          createElement(
            'div',
            {
              key: item.label,
              style: {
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                borderLeft: `10px solid ${item.accent}`,
                paddingLeft: 18,
              },
            },
            createElement(
              'div',
              {
                style: {
                  display: 'flex',
                  color: '#64748b',
                  fontSize: 18,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                },
              },
              item.label,
            ),
            createElement(
              'div',
              {
                style: {
                  display: 'flex',
                  color: '#111827',
                  fontSize: 24,
                  fontWeight: 800,
                  lineHeight: 1.15,
                  marginTop: 8,
                },
              },
              item.value,
            ),
          ),
        ),
      ),
    ),
  )
}
