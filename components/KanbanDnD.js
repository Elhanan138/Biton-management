'use client';
import { useEffect } from 'react';

// גרירת כרטיסים בין עמודות הקנבן → שינוי סטטוס (שולח את טופס ההעברה הנסתר)
export default function KanbanDnD({ formId }) {
  useEffect(() => {
    const form = document.getElementById(formId);
    const cards = [...document.querySelectorAll('.kcard[data-id]')];
    const cols = [...document.querySelectorAll('.kcol[data-status]')];
    let dragId = null;
    const off = [];
    const on = (el, ev, fn) => { el.addEventListener(ev, fn); off.push(() => el.removeEventListener(ev, fn)); };
    cards.forEach((c) => {
      c.draggable = true;
      on(c, 'dragstart', (e) => { dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); });
      on(c, 'dragend', () => { c.classList.remove('dragging'); cols.forEach((x) => x.classList.remove('drop')); });
    });
    cols.forEach((col) => {
      on(col, 'dragover', (e) => { e.preventDefault(); col.classList.add('drop'); });
      on(col, 'dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('drop'); });
      on(col, 'drop', (e) => {
        e.preventDefault(); col.classList.remove('drop');
        const id = dragId || e.dataTransfer.getData('text/plain');
        const card = document.querySelector(`.kcard[data-id="${id}"]`);
        if (!id || !card || card.dataset.status === col.dataset.status) return;
        col.appendChild(card); // תגובה מיידית במסך
        form.elements.id.value = id;
        form.elements.status.value = col.dataset.status;
        form.requestSubmit();
      });
    });
    return () => off.forEach((f) => f());
  });
  return null;
}
