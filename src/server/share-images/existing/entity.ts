import { createElement } from 'react'
import type { EntityShareImageViewModel } from './entity-data'

const IMAGE_WIDTH = 1200
const IMAGE_HEIGHT = 630
type ShareKpi = EntityShareImageViewModel['kpis'][number]

function renderMetaChip(text: string, index: number) {
  return createElement(
    'div',
    {
      key: `meta-${index}`,
      style: {
        display: 'flex',
        alignItems: 'center',
        borderRadius: 999,
        padding: '8px 16px',
        backgroundColor: '#f1f5f9',
        color: '#1e293b',
        fontSize: 22,
        fontWeight: 500,
      },
    },
    text,
  )
}

function renderKpiCard(kpi: ShareKpi, index: number) {
  return createElement(
    'div',
    {
      key: `kpi-${index}`,
      style: {
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        backgroundColor: '#f8fafc',
        border: '2px solid #e2e8f0',
        borderRadius: 18,
        boxShadow: '0 10px 24px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.06)',
        padding: '20px 24px',
      },
    },
    createElement(
      'div',
      {
        style: {
          color: '#64748b',
          fontSize: 20,
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          marginBottom: 10,
        },
      },
      kpi.label,
    ),
    createElement(
      'div',
      {
        style: {
          color: kpi.valueColor,
          fontSize: 34,
          fontWeight: 700,
          lineHeight: 1.12,
        },
      },
      kpi.value,
    ),
  )
}

export function renderEntityCard({ data: viewModel }: { readonly data: EntityShareImageViewModel }) {
  const titleLength = viewModel.title.length
  const titleFontSize = titleLength > 90 ? 38 : titleLength > 72 ? 42 : titleLength > 56 ? 48 : 56
  const titleMaxHeight = Math.round(titleFontSize * 2.2)

  return createElement(
    'div',
    {
      style: {
        width: `${IMAGE_WIDTH}px`,
        height: `${IMAGE_HEIGHT}px`,
        display: 'flex',
        fontFamily: 'Inter',
        background: 'linear-gradient(140deg, #39d4ff 0%, #2f85ff 34%, #3552f5 60%, #7145ff 80%, #f36ac9 100%)',
        padding: '42px',
      },
    },
    createElement(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          backgroundColor: '#ffffff',
          borderRadius: 32,
          border: '10px solid #dbe4ee',
          padding: '34px 40px',
          boxShadow: '0 34px 86px rgba(15, 23, 42, 0.22), 0 12px 30px rgba(15, 23, 42, 0.12)',
        },
      },
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 20,
          },
        },
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              backgroundColor: '#dbeafe',
              borderRadius: 999,
              padding: '8px 18px',
              color: '#1e3a8a',
              fontSize: 20,
              fontWeight: 700,
            },
          },
          viewModel.badge,
        ),
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: 18,
              color: '#475569',
              fontWeight: 500,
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
            flexDirection: 'column',
            marginBottom: 22,
          },
        },
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: titleFontSize,
              color: '#0f172a',
              fontWeight: 800,
              letterSpacing: -1,
              lineHeight: 1.02,
              maxHeight: titleMaxHeight,
              overflow: 'hidden',
              marginBottom: 8,
            },
          },
          viewModel.title,
        ),
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              gap: 14,
              marginBottom: 4,
            },
          },
          createElement(
            'span',
            {
              style: {
                display: 'flex',
                fontSize: 40,
                color: '#0f172a',
                fontWeight: 800,
                letterSpacing: -0.6,
                lineHeight: 1,
              },
            },
            viewModel.yearLabel,
          ),
          createElement(
            'span',
            {
              style: {
                display: 'flex',
                fontSize: 26,
                color: '#334155',
                fontWeight: 600,
                lineHeight: 1.1,
              },
            },
            viewModel.contextLine,
          ),
        ),
      ),
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            gap: 12,
            marginBottom: 20,
            flexWrap: 'wrap',
          },
        },
        ...viewModel.metaItems.map((item, index) => renderMetaChip(item, index)),
      ),
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            gap: 14,
            marginBottom: 24,
          },
        },
        ...viewModel.kpis.map((kpi, index) => renderKpiCard(kpi, index)),
      ),
      createElement(
        'div',
        {
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 'auto',
            borderTop: '1px solid #e2e8f0',
            paddingTop: 16,
          },
        },
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              fontSize: 26,
              fontWeight: 700,
              color: '#0f172a',
            },
          },
          viewModel.footerBrand,
        ),
        createElement(
          'div',
          {
            style: {
              display: 'flex',
              maxWidth: 700,
              fontSize: 18,
              fontWeight: 500,
              color: '#475569',
              overflow: 'hidden',
            },
          },
          viewModel.footerLink,
        ),
      ),
    ),
  )
}
