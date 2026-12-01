const track = document.querySelector('.partners-track');
const duplicate = track.firstElementChild.cloneNode(true);
duplicate.setAttribute('aria-hidden', 'true');
track.append(duplicate);
track.classList.add('is-looping');

// Scale the device mockups' 941x425 design canvas to fit .devices.
const devices = document.querySelector('.devices');
if (devices) {
  const fitDevices = () => devices.style.setProperty('--fit', Math.min(devices.clientWidth / 941, devices.clientHeight / 425));
  new ResizeObserver(fitDevices).observe(devices);
}
