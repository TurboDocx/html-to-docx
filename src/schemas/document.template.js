import namespaces from '../namespaces';
import { escapeXml } from '../utils/xml-escape';

const generateDocumentTemplate = (width, height, orientation, margins) => `
  <?xml version="1.0" encoding="UTF-8" standalone="yes"?>

    <w:document
        xmlns:a="${namespaces.a}"
        xmlns:cdr="${namespaces.cdr}"
        xmlns:o="${namespaces.o}"
        xmlns:pic="${namespaces.pic}"
        xmlns:r="${namespaces.r}"
        xmlns:v="${namespaces.v}"
        xmlns:ve="${namespaces.ve}"
        xmlns:vt="${namespaces.vt}"
        xmlns:w="${namespaces.w}"
        xmlns:w10="${namespaces.w10}"
        xmlns:wp="${namespaces.wp}"
        xmlns:wne="${namespaces.wne}"
        >
        <w:body>
            <w:sectPr>
                <w:pgSz w:w="${escapeXml(width)}" w:h="${escapeXml(height)}" w:orient="${escapeXml(
  orientation
)}" />
                <w:pgMar w:top="${escapeXml(margins.top)}"
                        w:right="${escapeXml(margins.right)}"
                        w:bottom="${escapeXml(margins.bottom)}"
                        w:left="${escapeXml(margins.left)}"
                        w:header="${escapeXml(margins.header)}"
                        w:footer="${escapeXml(margins.footer)}"
                        w:gutter="${escapeXml(margins.gutter)}"/>
            </w:sectPr>
        </w:body>
    </w:document>
  `;

export default generateDocumentTemplate;
