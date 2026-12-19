"""One cap for every list an endpoint returns.

Lists grow with the number of bookings, messages and listings. Without a cap, one busy account or
one old database would make a single request read and send everything. The newest rows come first
where a list has an order, so the cap cuts the oldest.
"""

MAX_ROWS = 500
