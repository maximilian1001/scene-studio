# Modified by maximilian1001 (2026): kelvin_to_xy for lights with an own white tone.
from homeassistant.util.color import (
    color_RGB_to_xy,
    color_temperature_to_rgb
)

ct_xy_lookup_table = {}
resolution = 50

for temperature in range(2000, 6500 + resolution, resolution):
    rgb = color_temperature_to_rgb(temperature)
    ct_xy_lookup_table[temperature] = color_RGB_to_xy(*rgb)


def find_closest_ct_match(x, y):
    color_temps = list(ct_xy_lookup_table.keys())

    lowest_temp = ct_xy_lookup_table[color_temps[0]]
    highest_temp = ct_xy_lookup_table[color_temps[-1]]

    distance_to_lowest_temp = (x - lowest_temp[0]) ** 2 + (y - lowest_temp[1]) ** 2
    distance_to_highest_temp = (x - highest_temp[0]) ** 2 + (y - highest_temp[1]) ** 2

    if distance_to_lowest_temp < distance_to_highest_temp:
        range_to_iterate = range(0, len(color_temps))
    else:
        range_to_iterate = range(len(color_temps) - 1, -1, -1)

    min_distance = float('inf')
    closest_match = None

    for i in range_to_iterate:
        coord_pair = ct_xy_lookup_table[color_temps[i]]
        x_diff = coord_pair[0] - x
        y_diff = coord_pair[1] - y
        distance = (x_diff ** 2 + y_diff ** 2) ** 0.5

        if distance < min_distance:
            min_distance = distance
            closest_match = color_temps[i]
        else:
            # Break out of the loop if the distance starts increasing
            break

    return closest_match


def kelvin_to_xy(kelvin):
    """White tone as CIE xy on the Planckian locus (like kelvinToXy in js/palette.ts).

    Home Assistant's own conversion goes through screen colors and is clearly more orange.
    """
    t = max(1667, min(25000, kelvin))
    if t <= 4000:
        x = -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.179910
    else:
        x = -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.240390
    if t <= 2222:
        y = -1.1063814 * x ** 3 - 1.34811020 * x ** 2 + 2.18555832 * x - 0.20219683
    elif t <= 4000:
        y = -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
    else:
        y = 3.0817580 * x ** 3 - 5.87338670 * x ** 2 + 3.75112997 * x - 0.37001483
    return round(x, 4), round(y, 4)
