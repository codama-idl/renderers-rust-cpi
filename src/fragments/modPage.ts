import { snakeCase } from '@codama/fragments/casing';

import { Fragment, fragment, getPageFragment, mergeFragments, RenderScope } from '../utils';

export function getModPageFragment(
    scope: Pick<RenderScope, 'dependencyMap'> & { items: { identifier: string }[] },
): Fragment | undefined {
    const imports = getModImportsFragment(scope.items);
    if (!imports) return;

    return getPageFragment(imports, scope);
}

export function getModImportsFragment(items: { identifier: string }[]): Fragment | undefined {
    if (items.length === 0) return;

    const sortedItems = items.slice().sort((a, b) => a.identifier.localeCompare(b.identifier));
    const modStatements = mergeFragments(
        sortedItems.map(item => fragment`pub mod r#${snakeCase(item.identifier)};`),
        cs => cs.join('\n'),
    );
    const useStatements = mergeFragments(
        sortedItems.map(item => fragment`pub use self::r#${snakeCase(item.identifier)}::*;`),
        cs => cs.join('\n'),
    );

    return mergeFragments([modStatements, useStatements], cs => cs.join('\n\n'));
}
