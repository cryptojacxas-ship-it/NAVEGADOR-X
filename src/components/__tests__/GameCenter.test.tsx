import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GameCenter } from '../GameCenter';

describe('GameCenter', () => {
  it('renders the built-in NEXUS DEFENDER arcade and controls', () => {
    render(<GameCenter />);
    expect(screen.getByRole('heading', { name: 'Game Center' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'NEXUS DEFENDER' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reiniciar/ })).toBeInTheDocument();
    expect(screen.getByText('Récord local')).toBeInTheDocument();
  });

  it('keeps the game frame sandboxed without same-origin or host permissions', () => {
    render(<GameCenter />);
    const frame = screen.getByTitle('NEXUS DEFENDER — juego arcade aislado');
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame).not.toHaveAttribute('allow');
    expect(frame.getAttribute('srcdoc')).toContain("default-src 'none'");
    expect(frame.getAttribute('srcdoc')).toContain("script-src 'unsafe-inline'");
  });
});
