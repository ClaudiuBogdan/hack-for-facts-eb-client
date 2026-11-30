import { Annotation, CircleSubject, Connector, EditableAnnotation, Label } from '@visx/annotation';
import { TAnnotation } from '@/schemas/charts';
import { AnnotationPositionChange } from './interfaces';
import { useChartHeight, useChartWidth, usePlotArea, ZIndexLayer } from 'recharts';
import { applyAlpha } from '../utils';
import { ANNOTATION_Z_INDEX, useChartStyle } from '../chart-style';

interface ChartAnnotationProps {
    annotation: TAnnotation;
    globalEditable: boolean;
    onPositionChange: (pos: AnnotationPositionChange) => void;
}

export function ChartAnnotation(props: ChartAnnotationProps) {
    const style = useChartStyle();
    if (style === 'classic') return <PlacedAnnotation {...props} refined={false} />;
    // Drawn in its own layer above the lines and dots, so the label is never crossed by the data it explains.
    // A press on the annotation is the annotation's: it does not also start the chart's difference selection,
    // whose shaded range would otherwise take the release and lose the move.
    return (
        <ZIndexLayer zIndex={ANNOTATION_Z_INDEX}>
            <g onMouseDown={(event) => event.stopPropagation()} onTouchStart={(event) => event.stopPropagation()}>
                <PlacedAnnotation {...props} refined />
            </g>
        </ZIndexLayer>
    );
}

function PlacedAnnotation({ annotation, globalEditable, onPositionChange, refined }: ChartAnnotationProps & { readonly refined: boolean }) {
    const chartWidth = useChartWidth();
    const chartHeight = useChartHeight();
    const plotArea = usePlotArea();

    if (!plotArea || !chartWidth || !chartHeight) return null;

    const xPos = annotation.pX * plotArea.width + plotArea.x;
    const yPos = annotation.pY * plotArea.height + plotArea.y;
    const xDelta = annotation.pXDelta * plotArea.width;
    const yDelta = annotation.pYDelta * plotArea.height;

    if (!globalEditable && annotation.locked) {
        return (
            <Annotation
                key={annotation.id}
                x={xPos}
                y={yPos}
                dx={xDelta}
                dy={yDelta}
            >
                <AnnotationContent annotation={annotation} refined={refined} />
            </Annotation>
        )
    }

    return (
        <EditableAnnotation
            key={annotation.id}
            x={xPos}
            y={yPos}
            dx={xDelta}
            dy={yDelta}
            width={chartWidth}
            height={chartHeight}
            {...(refined ? refinedHandles(annotation.color) : {})}
            onDragEnd={({ x, y, dx, dy }) => {
                const pX = (x - plotArea.x) / plotArea.width;
                const pY = (y - plotArea.y) / plotArea.height;
                const pXDelta = dx / plotArea.width;
                const pYDelta = dy / plotArea.height;
                onPositionChange({ annotationId: annotation.id, position: { pX, pY, pXDelta, pYDelta } });
            }}
        >
            <AnnotationContent annotation={annotation} refined={refined} />
        </EditableAnnotation>
    )
}


/**
 * The point's ring stays where the reader clicks; the label is moved by a small dot on its anchor line, clear of the title.
 * Both are tools, not part of the picture: they show while the pointer is over the chart. The image export reads an
 * SVG's attributes, not its classes, so the attribute keeps them out of a downloaded image.
 */
const HANDLE = 'no-export transition-opacity motion-reduce:transition-none [.recharts-wrapper:hover_&]:opacity-100';

function refinedHandles(color: string) {
    return {
        subjectDragHandleProps: { r: 11, stroke: color, strokeOpacity: 0.55, strokeWidth: 1.25, strokeDasharray: '3,3', opacity: 0, className: HANDLE },
        labelDragHandleProps: { r: 4.5, stroke: color, strokeWidth: 1.5, strokeDasharray: 'none', opacity: 0, fill: '#ffffff', className: `fill-background ${HANDLE}` },
    };
}

const AnnotationContent = ({ annotation, refined }: { annotation: TAnnotation; refined: boolean }) => {
    if (refined) {
        return (
            <>
                {annotation.connector && <Connector stroke={annotation.color} pathProps={{ strokeWidth: 1.25 }} type={annotation.subject ? 'line' : 'elbow'} />}
                {annotation.subject && <CircleSubject stroke={annotation.color} strokeWidth={1.5} radius={6} />}
                {annotation.label && <Label
                    anchorLineStroke={annotation.color}
                    titleFontSize={13}
                    titleFontWeight={600}
                    subtitleFontSize={12}
                    subtitleFontWeight={400}
                    title={annotation.title}
                    subtitle={annotation.subtitle}
                    backgroundPadding={{ top: 6, right: 10, bottom: 6, left: 10 }}
                    // The attribute is the exported image's colour; on screen the class follows the theme.
                    backgroundFill="#ffffff"
                    backgroundProps={{ rx: 4, stroke: applyAlpha(annotation.color, 0.35), strokeWidth: 1, className: 'fill-background' }}
                    titleProps={{ className: 'fill-foreground' }}
                    subtitleProps={{ className: 'fill-muted-foreground' }}
                />}
            </>
        );
    }
    return (
        <>
            {annotation.connector && <Connector stroke={annotation.color} type={annotation.subject ? 'line' : 'elbow'} />}
            {annotation.subject && <CircleSubject stroke={annotation.color} />}
            {annotation.label && <Label
                anchorLineStroke={annotation.color}
                titleFontSize={14}
                subtitleFontSize={12}
                title={annotation.title}
                subtitle={annotation.subtitle}
                backgroundFill={applyAlpha(annotation.color, 0.1)}
            />}
        </>
    )
}