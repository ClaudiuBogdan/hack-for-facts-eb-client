import { classificationTree } from '#classification-trees';
import { getUserLocale } from '@/lib/utils';

type ClassificationNode = {
    code?: string;
    description: string;
    children?: ClassificationNode[];
};

const maps = new Map<string, Map<string, string>>();

function flattenClassifications(nodes: ClassificationNode[], map: Map<string, string>) {
    for (const node of nodes) {
        if (node.code) {
            map.set(node.code, node.description);
        }
        if (node.children) {
            flattenClassifications(node.children, map);
        }
    }
}

function getActiveMap(): Map<string, string> {
    const locale = getUserLocale();
    let map = maps.get(locale);
    if (!map) {
        map = new Map();
        flattenClassifications(classificationTree('functional', locale), map);
        maps.set(locale, map);
    }
    return map;
}

export function getClassificationName(code: string): string | undefined {
    const name = getActiveMap().get(code);
    if (!name && code.endsWith('00')) {
        return getClassificationName(code.substring(0, code.length - 3));
    }
    return name;
}

export function getClassificationParent(code: string): string | null {
    if (!code.includes('.')) return null;
    return code.substring(0, code.lastIndexOf('.'));
}
