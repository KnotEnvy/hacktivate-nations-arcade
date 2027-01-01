import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UsernameForm } from '@/components/arcade/UsernameForm';

const open = (onRename: jest.Mock) => {
  render(<UsernameForm current="Ada" onRename={onRename} />);
  fireEvent.click(screen.getByRole('button', { name: 'Change name' }));
  return screen.getByLabelText('Username') as HTMLInputElement;
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save name' }));

describe('UsernameForm', () => {
  it('saves a new name and closes', async () => {
    const onRename = jest.fn().mockResolvedValue('saved');
    const input = open(onRename);
    expect(input.value).toBe('Ada');
    fireEvent.change(input, { target: { value: '  Bo ' } });
    save();
    await screen.findByText('Your name was changed.');
    expect(onRename).toHaveBeenCalledWith('Bo');
    expect(screen.queryByLabelText('Username')).toBeNull();
  });

  it('says kindly that a name is refused, without repeating it, and lets the player try again', async () => {
    const onRename = jest.fn().mockResolvedValueOnce('refused').mockResolvedValueOnce('saved');
    const input = open(onRename);
    fireEvent.change(input, { target: { value: 'rude word' } });
    save();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/can’t be used here/);
    expect(alert.textContent).not.toContain('rude');
    fireEvent.change(input, { target: { value: 'Cy' } });
    expect(screen.queryByRole('alert')).toBeNull();
    save();
    await screen.findByText('Your name was changed.');
  });

  it('keeps what was typed when it could not be saved', async () => {
    const input = open(jest.fn().mockResolvedValue('failed'));
    fireEvent.change(input, { target: { value: 'Bo' } });
    save();
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be saved/);
    expect(input.value).toBe('Bo');
  });

  it('asks for nothing when the name is empty or the same', async () => {
    const onRename = jest.fn();
    const input = open(onRename);
    fireEvent.change(input, { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Save name' })).toHaveProperty('disabled', true);
    fireEvent.change(input, { target: { value: 'Ada ' } });
    save();
    await waitFor(() => expect(screen.queryByLabelText('Username')).toBeNull());
    expect(onRename).not.toHaveBeenCalled();
  });
});
