import React from 'react';
import { translateText } from '../utils/translations';

const TRANSLATABLE_ATTRIBUTES = ['aria-label', 'placeholder', 'title'];

function translateNode(node, language) {
  if (Array.isArray(node)) {
    return React.Children.map(node, child => translateNode(child, language));
  }
  if (typeof node === 'string') {
    const trimmed = node.trim();
    return trimmed ? node.replace(trimmed, translateText(trimmed, language)) : node;
  }
  if (!React.isValidElement(node)) return node;
  if (node.type !== React.Fragment && typeof node.type !== 'string') return node;

  const props = {};
  for (const attribute of TRANSLATABLE_ATTRIBUTES) {
    if (typeof node.props[attribute] === 'string') {
      props[attribute] = translateText(node.props[attribute], language);
    }
  }
  return React.cloneElement(node, props, translateNode(node.props.children, language));
}

const TranslateTree = ({ language, children }) => (
  <>{translateNode(children, language)}</>
);

export default TranslateTree;
