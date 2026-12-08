import Mascot from "./Mascot.jsx";

export default function Brand({ onClick, look = false }) {
  return (
    <button className="brand display" type="button" onClick={onClick} aria-label="Sekku home">
      <Mascot size={30} mood="happy" look={look} />
      sekku
    </button>
  );
}
