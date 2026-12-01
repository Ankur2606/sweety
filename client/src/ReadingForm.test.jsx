import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import ReadingForm from "./components/ReadingForm.jsx";

const slots = [
  { key: "morning_fasting", label: "Morning (fasting)" },
  { key: "after_lunch", label: "After lunch" },
];
const setup = (onSubmit = vi.fn().mockResolvedValue()) => {
  render(<ReadingForm slots={slots} today="2026-10-15" onSubmit={onSubmit} />);
  return { onSubmit, user: userEvent.setup() };
};

test("shows an error when the value is empty", async () => {
  const { user, onSubmit } = setup();
  await user.selectOptions(screen.getByLabelText("Time slot"), "after_lunch");
  await user.click(screen.getByRole("button", { name: "Save reading" }));
  expect(screen.getByText("Please enter a glucose value.")).toBeInTheDocument();
  expect(onSubmit).not.toHaveBeenCalled();
});

test.each(["39", "601", "99.5", "abc"])("rejects %s as a value", async (v) => {
  const { user, onSubmit } = setup();
  await user.selectOptions(screen.getByLabelText("Time slot"), "after_lunch");
  await user.type(screen.getByLabelText("Glucose (mg/dl)"), v);
  await user.click(screen.getByRole("button", { name: "Save reading" }));
  expect(screen.getByText("Value must be between 40 and 600 mg/dl.")).toBeInTheDocument();
  expect(onSubmit).not.toHaveBeenCalled();
});

test("rejects a future date", async () => {
  const { user, onSubmit } = setup();
  const date = screen.getByLabelText("Date");
  await user.clear(date);
  await user.type(date, "2026-10-16");
  await user.selectOptions(screen.getByLabelText("Time slot"), "after_lunch");
  await user.type(screen.getByLabelText("Glucose (mg/dl)"), "120");
  await user.click(screen.getByRole("button", { name: "Save reading" }));
  expect(screen.getByText("Date cannot be in the future.")).toBeInTheDocument();
  expect(onSubmit).not.toHaveBeenCalled();
});

test("submits a valid reading as numbers", async () => {
  const { user, onSubmit } = setup();
  await user.selectOptions(screen.getByLabelText("Time slot"), "morning_fasting");
  await user.type(screen.getByLabelText("Glucose (mg/dl)"), "104");
  await user.click(screen.getByRole("button", { name: "Save reading" }));
  expect(onSubmit).toHaveBeenCalledWith({ date: "2026-10-15", slot: "morning_fasting", value: 104 });
});

test("shows the server message when the server rejects the reading", async () => {
  const err = Object.assign(new Error("x"), { errors: { slot: "You already have an After lunch reading for this date." } });
  const { user } = setup(vi.fn().mockRejectedValue(err));
  await user.selectOptions(screen.getByLabelText("Time slot"), "after_lunch");
  await user.type(screen.getByLabelText("Glucose (mg/dl)"), "120");
  await user.click(screen.getByRole("button", { name: "Save reading" }));
  expect(await screen.findByText("You already have an After lunch reading for this date.")).toBeInTheDocument();
});
