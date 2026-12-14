// All three donor kits shipped the same assembler with separate module metadata.
export * from "../../../geometry/modeling";
import {defineSubjectAsset, type AssetSpec} from "../../../geometry/modeling";
const pack = {id:"track-kit", title:"PlayDrop Track Kit", sourceProject:"playdrop-templates/packs/track-kit"};
export const defineAsset = (spec:AssetSpec) => defineSubjectAsset(spec, pack);
