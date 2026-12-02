import { MAX_SCORE, QUESTIONS_PER_DAY } from '../utils/scoring';
import { Modal } from './Modal';

export function TutorialModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to Play" onClose={onClose}>
      <ol className="how-list">
        <li>Guess when each historical event happened.</li>
        <li>Move the timeline slider to select your answer.</li>
        <li>Accurate guesses earn points and keep you safe.</li>
        <li>Bad guesses make you walk the plank.</li>
        <li>Survive all {QUESTIONS_PER_DAY} questions and share your score.</li>
      </ol>
      <p style={{ textAlign: 'center', fontWeight: 800, margin: '0 0 12px' }}>
        Maximum score: {MAX_SCORE.toLocaleString('en-US')} points
      </p>
      <p className="fine" style={{ marginBottom: 12 }}>
        Each guess is worth up to 1,000 points. Close guesses keep you in place. Far-off guesses push you up to four steps along
        the eight-step plank. Fall off and you can still finish the day from the water. A new puzzle sets sail every midnight Eastern Time.
      </p>
      <button className="btn" type="button" onClick={onClose} autoFocus>LET'S SET SAIL</button>
    </Modal>
  );
}
