import { CODAMA_ERROR__VERSION_MISMATCH, CodamaError } from '@codama/errors';
import { createRenderMap, mergeRenderMaps } from '@codama/fragments';
import { snakeCase } from '@codama/fragments/casing';
import {
    CODAMA_VERSION,
    getAllInstructionsWithSubs,
    getAllPrograms,
    getCodamaVersionMajor,
    isNode,
} from '@codama/nodes';
import {
    extendVisitor,
    getByteSizeVisitor,
    interceptFirstVisitVisitor,
    LinkableDictionary,
    NodeStack,
    pipe,
    recordLinkablesOnFirstVisitVisitor,
    recordNodeStackVisitor,
    staticVisitor,
    visit,
} from '@codama/visitors-core';

import { getInstructionPageFragment, getProgramModPageFragment, getRootModPageFragment } from '../fragments';
import { getInstructionModPageFragment } from '../fragments/instructionModPage';
import {
    assertValidRenderedAttributes,
    Fragment,
    getImportFromFactory,
    GetRenderMapOptions,
    getTraitsFromNodeFactory,
    RenderScope,
} from '../utils';
import { getTypeManifestVisitor } from './getTypeManifestVisitor';

export function getRenderMapVisitor(options: GetRenderMapOptions = {}) {
    const linkables = new LinkableDictionary();
    const stack = new NodeStack();

    const renderParentInstructions = options.renderParentInstructions ?? false;
    const dependencyMap = options.dependencyMap ?? {};
    const getImportFrom = getImportFromFactory(options.linkOverrides ?? {});
    const getTraitsFromNode = getTraitsFromNodeFactory(options.traitOptions);
    const typeManifestVisitor = getTypeManifestVisitor({ getImportFrom, getTraitsFromNode });
    const byteSizeVisitor = getByteSizeVisitor(linkables, { stack });

    const renderScope: RenderScope = {
        byteSizeVisitor,
        dependencyMap,
        getImportFrom,
        getTraitsFromNode,
        linkables,
        renderParentInstructions,
        typeManifestVisitor,
    };

    return pipe(
        staticVisitor(() => createRenderMap<Fragment>(), {
            keys: ['rootNode', 'programNode', 'instructionNode', 'accountNode', 'definedTypeNode'],
        }),
        v =>
            extendVisitor(v, {
                visitInstruction(node) {
                    const instructionPath = stack.getPath('instructionNode');
                    return createRenderMap(
                        `instructions/${snakeCase(node.identifier)}.rs`,
                        getInstructionPageFragment({ ...renderScope, instructionPath }),
                    );
                },

                visitProgram(node, { self }) {
                    return mergeRenderMaps([
                        ...getAllInstructionsWithSubs(node, {
                            leavesOnly: !renderParentInstructions,
                        }).map(ix => visit(ix, self)),
                    ]);
                },

                visitRoot(node, { self }) {
                    const programsToExport = getAllPrograms(node);
                    const instructionsToExport = getAllInstructionsWithSubs(node, {
                        leavesOnly: !renderParentInstructions,
                    });
                    const scope = { ...renderScope, instructionsToExport, programsToExport };

                    return mergeRenderMaps([
                        createRenderMap({
                            ['instructions/mod.rs']: getInstructionModPageFragment({
                                ...renderScope,
                                instructions: instructionsToExport,
                            }),
                            ['mod.rs']: getRootModPageFragment(scope),
                            ['programs/mod.rs']: getProgramModPageFragment(scope),
                        }),
                        ...programsToExport.map(p => visit(p, self)),
                    ]);
                },
            }),
        v => recordNodeStackVisitor(v, stack),
        v => recordLinkablesOnFirstVisitVisitor(v, linkables),
        // Trees of another major version of the Codama standard have other node kinds and attributes,
        // so they are rejected before rendering anything. So are attributes that would be written
        // into generated code as they are, e.g. sizes that are not numbers.
        v =>
            interceptFirstVisitVisitor(v, (node, next) => {
                if (
                    isNode(node, 'rootNode') &&
                    getCodamaVersionMajor(node.version) !== getCodamaVersionMajor(CODAMA_VERSION)
                ) {
                    throw new CodamaError(CODAMA_ERROR__VERSION_MISMATCH, {
                        codamaVersion: CODAMA_VERSION,
                        rootVersion: node.version,
                    });
                }
                assertValidRenderedAttributes(node);
                return next(node);
            }),
    );
}
