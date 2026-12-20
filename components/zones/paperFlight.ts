// Bend a print along a moving contact line. Integrating tangent angles keeps
// the paper's arc length constant as the last edge rolls down onto the page.
const count = 16;
const smooth = (n: number) => {
  const x = Math.min(1, Math.max(0, n));
  return x*x*(3-2*x);
};

export function paperCurve(t: number) {
  const contact = smooth((t-.42)/.57);
  const bend = .48 + .58*smooth(t/.52);
  const strips = [];
  let x = 0, z = 0;
  for (let i = 0; i < count; i++) {
    const u = (i+.5)/count;
    const angle = bend * smooth((u-contact)/.8);
    strips.push({ x, z, angle });
    x += Math.cos(angle)/count;
    z += Math.sin(angle)/count;
  }
  return { strips, contact, bend };
}

export function flyPrint(node: HTMLElement, width: number, side: number, delay: number, done: () => void) {
  const paper = node.querySelector('figure')!;
  const sheet = document.createElement('div');
  sheet.className = 'flying-sheet';
  sheet.style.setProperty('--across',side > 0 ? 'to right' : 'to left');
  sheet.setAttribute('aria-hidden', 'true');
  // Only moving prints have facets. Clip copies of the same decoded photo,
  // caption and border together, with a subpixel overlap at each joint.
  const strips = Array.from({length:count}, (_, i) => {
    const copy = paper.cloneNode(true) as HTMLElement;
    const left = (side > 0 ? i : count-1-i)*100/count;
    const right = 100-left-100/count;
    copy.style.clipPath = `inset(0 calc(${right}% - .5px) 0 calc(${left}% - .5px))`;
    copy.querySelector('img')!.loading = 'eager';
    sheet.append(copy);
    return copy;
  });
  node.append(sheet);
  const start = performance.now()+delay;
  const duration = 830;
  let frame = 0;
  function finish() {
    cancelAnimationFrame(frame);
    sheet.remove();
    node.style.removeProperty('filter');
    node.dataset.pasted = 'true';
    done();
  }
  function draw(now: number) {
    const t = Math.max(0,(now-start)/duration);
    if (t >= 1) return finish();
    const air = 1-smooth(t/.61);
    const sweep = Math.sin(Math.PI*(1-air));
    const dx = side*(air*Math.min(innerWidth*.35,width*2.4) + sweep*width*.09);
    const dy = -air*Math.min(innerHeight*.38,width*1.9) + sweep*width*.13;
    sheet.style.opacity = String(smooth(t/.16));
    const flight = `perspective(${width*4}px)
      translate3d(${dx}px,${dy}px,${width*air*.86}px)
      rotateZ(${side*(air*23-sweep*4)}deg) rotateX(${-air*39-sweep*12}deg)
      rotateY(${side*air*19}deg)`;
    node.style.filter = `drop-shadow(1px ${4+air*18}px ${4+air*14}px #0006)`;
    const curve = paperCurve(t);
    sheet.style.setProperty('--contact',curve.contact*100+'%');
    sheet.style.setProperty('--bend',String(curve.bend));
    curve.strips.forEach(({x,z,angle}, i) => {
      const style = strips[i].style;
      style.transform = `${flight} translate3d(${side*(x-.5)*width}px,0,${z*width}px)
        rotateY(${-side*angle}rad) translateX(${side*(.5-i/count)*width}px)`;
    });
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return finish;
}
