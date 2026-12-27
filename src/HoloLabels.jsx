import './HoloLabels.css';

/**
 * Readable HTML labels that float above each hologram (HoloScene positions them every frame).
 * Real buttons: keyboard-focusable, indexable, and they open the item's details.
 */
export default function HoloLabels({ items, labelsRef, hoverId, onHover, onOpen }) {
  const register = id => el => {
    if (el) labelsRef.current.set(id, el);
    else labelsRef.current.delete(id);
  };

  return (
    <div className="holo-labels">
      {items.map(item => (
        <button
          key={item.id}
          ref={register(item.id)}
          type="button"
          data-ui
          className={`holo-label${hoverId === item.id ? ' is-hover' : ''}`}
          onPointerEnter={() => onHover(item.id)}
          onPointerLeave={() => onHover(null)}
          onFocus={() => onHover(item.id)}
          onBlur={() => onHover(null)}
          onClick={() => onOpen(item)}
        >
          <span className="holo-label-meta">{item.meta}</span>
          <span className="holo-label-title">{item.title}</span>
          <span className="holo-label-summary">{item.summary}</span>
          <span className="holo-label-cta">[ abrir ]</span>
        </button>
      ))}
    </div>
  );
}
