/**
 * Every Fern MDX component, keyed by the tag name pages use. src/theme/MDXComponents.tsx spreads
 * this map so pages render the tags without imports. See README.md in this folder.
 */
import {Accordion, AccordionGroup} from './Accordion';
import {Callout, Check, ErrorCallout, Info, Note, Success, Tip, Warning} from './Callout';
import {Card, CardGroup, Cards} from './Card';
import {CodeBlock, CodeBlocks} from './CodeBlocks';
import {Frame} from './Frame';
import Icon from './Icon';
import {Badge, Button, FernImg, Markdown, Tooltip} from './Misc';
import {Indent, ParamField} from './ParamField';
import {
  EndpointRequestSnippet,
  EndpointResponseSnippet,
  EndpointSchemaSnippet,
  FernSchemaProperties,
  FernSchemaSection,
  FernSchemaVariants,
  Schema,
  WebhookPayloadSnippet,
} from './spec/SpecSnippets';
import {Step, Steps} from './Steps';
import {Tab, Tabs} from './Tabs';

export const fernComponents = {
  // Layout and content
  Accordion,
  AccordionGroup,
  Card,
  CardGroup,
  Cards,
  CodeBlock,
  CodeBlocks,
  Frame,
  Icon,
  Indent,
  ParamField,
  Step,
  Steps,
  Tab,
  Tabs,
  Tooltip,
  Badge,
  Button,
  Markdown,
  // Callouts
  Callout,
  Note,
  Info,
  Warning,
  Tip,
  Check,
  Error: ErrorCallout,
  Success,
  // Spec-driven (filled in at build time by remark/index.ts + src/plugins/spec-data)
  EndpointSchemaSnippet,
  EndpointRequestSnippet,
  EndpointResponseSnippet,
  WebhookPayloadSnippet,
  Schema,
  // Internal: emitted by the spec expansion, never written by authors
  FernSchemaSection,
  FernSchemaProperties,
  FernSchemaVariants,
  // Internal: raw <img src="/…"> renamed by remark-fern so the path gets baseUrl
  FernImg,
};

export {FernIcon, useIconRegistry} from './Icon';
export {parseIcon} from './icons/parse';
export {default as InlineMarkdown} from './utils/InlineMarkdown';
export {default as MdxLink} from './utils/MdxLink';
