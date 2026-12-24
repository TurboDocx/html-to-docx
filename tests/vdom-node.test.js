/**
 * VNode counts what is under it the way virtual-dom does, hooks, widgets and thunks included.
 * The HTML parser makes none of those three, so this builds them by hand.
 */
import { VNode, VText, isVNode, isVText } from '../src/vdom';

// A hook has its methods on its prototype; an object that owns them is an ordinary value.
const hookWith = (methods) => Object.create(methods);
const nothing = () => {};
const widget = { type: 'Widget', destroy: nothing };
const thunk = { type: 'Thunk' };
const div = ({ properties, children }) => new VNode('div', properties, children);

describe('VNode', () => {
  it('fills in what it is not given', () => {
    expect(new VNode('p')).toMatchObject({
      tagName: 'p',
      properties: {},
      children: [],
      key: undefined,
      namespace: null,
      count: 0,
      hasWidgets: false,
      hasThunks: false,
      hooks: undefined,
      descendantHooks: false,
    });
  });

  it('keeps a key as text, and a namespace only if it is text', () => {
    expect(new VNode('p', {}, [], 0, 'urn:x')).toMatchObject({ key: '0', namespace: 'urn:x' });
    expect(new VNode('p', {}, [], null, 7)).toMatchObject({ key: undefined, namespace: null });
  });

  it('counts every node under it', () => {
    const inner = div({ children: [new VText('a'), new VText('b')] });
    expect(div({ children: [inner, new VText('c')] }).count).toBe(4);
  });

  it('collects the properties that can be unhooked', () => {
    const both = hookWith({ hook: nothing, unhook: nothing });
    const plain = { hook: nothing, unhook: nothing };
    const inherited = Object.create({ inherited: hookWith({ hook: nothing, unhook: nothing }) });
    const node = div({
      properties: { both, only: hookWith({ hook: nothing }), plain, text: 'x', none: null },
    });
    expect(node.hooks).toStrictEqual({ both });
    expect(div({ properties: inherited }).hooks).toBeUndefined();
  });

  it('says whether anything under it has hooks', () => {
    const hooked = div({ properties: { on: hookWith({ hook: nothing, unhook: nothing }) } });
    expect(hooked.descendantHooks).toBe(false);
    const parent = div({ children: [hooked, div({})] });
    expect(parent.descendantHooks).toBe(true);
    expect(div({ children: [parent] }).descendantHooks).toBe(true);
    expect(div({ children: [div({})] }).descendantHooks).toBe(false);
  });

  it('says whether it holds a widget that can be destroyed', () => {
    const parent = div({ children: [widget, widget] });
    expect(parent.hasWidgets).toBe(true);
    expect(div({ children: [parent, parent] }).hasWidgets).toBe(true);
    expect(div({ children: [{ type: 'Widget' }] }).hasWidgets).toBe(false);
  });

  it('says whether it holds a thunk', () => {
    const parent = div({ children: [thunk, thunk] });
    expect(parent).toMatchObject({ hasThunks: true, hasWidgets: false });
    expect(div({ children: [parent, parent] }).hasThunks).toBe(true);
    expect(div({ children: [null, 'text'] }).hasThunks).toBe(false);
  });
});

describe('isVNode and isVText', () => {
  it('tell the two apart', () => {
    const node = div({});
    const text = new VText(12);
    expect(text.text).toBe('12');
    expect([isVNode(node), isVNode(text), isVText(node), isVText(text)]).toStrictEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it.each([null, undefined])('are not true of %p', (value) => {
    expect(isVNode(value)).toBeFalsy();
    expect(isVText(value)).toBeFalsy();
  });
});
